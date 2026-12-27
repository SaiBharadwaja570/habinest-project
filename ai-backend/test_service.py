import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import main
from catalog import public_listings


class ServiceTests(unittest.TestCase):
    def setUp(self):
        offline = patch("rag.keys",return_value=(None,None))
        offline.start()
        self.addCleanup(offline.stop)
        self.client = TestClient(main.app)
        sample = {"_id": "a" * 24, "name": "Sample House", "address": "Sample Road",
                  "priceRange": 5000, "sharingType": "Double", "gender": "Coliving",
                  "ratings": [{"user": "private"}], "owner": "private"}
        listings = public_listings({"success": True, "data": [
            sample, {**sample, "_id": "b"*24, "priceRange": 8000}]})
        self.index = patch.object(main, "index", return_value={
            "mode": "local", "rows": [{"listing": item} for item in listings]})
        self.index.start()
        self.addCleanup(self.index.stop)

    def test_filtered_search(self):
        result = self.client.post("/v1/search", json={"question": "Double", "max_rent": 6000}).json()
        self.assertEqual(len(result["sources"]), 1)
        source = result["sources"][0]
        self.assertEqual(source["path"], "/" + "a"*24)
        self.assertNotIn("ratings", source)
        self.assertNotIn("owner", source)

    def test_credentials_required_and_invalid(self):
        result = self.client.post("/v1/ask", json={"question": "xyz"})
        self.assertEqual(result.status_code, 503)
        self.assertIn("credentials", result.json()["detail"])
        self.assertEqual(self.client.post("/v1/search", json={"question": "   "}).status_code, 422)
        self.assertEqual(self.client.post("/v1/search", json={"question": "PG", "limit": 100}).status_code, 422)
        self.assertEqual(self.client.post("/v1/ask", json={"question": "PG", "agent": True}).status_code, 422)

    def test_shortlist_scope(self):
        result = self.client.post("/v1/search", json={
            "question": "Compare costs", "listing_ids": ["b"*24]}).json()
        self.assertEqual([s["_id"] for s in result["sources"]], ["b"*24])

    def test_owner_search_uses_only_supplied_owner_records(self):
        owned = {"_id":"c"*24, "name":"My PG", "address":"Owner Road",
                 "priceRange":7000, "sharingType":"Single", "gender":"Women"}
        with patch.object(main, "index", side_effect=AssertionError("public catalog was read")):
            result = self.client.post("/v1/search", json={
                "question":"Show my PG", "role":"owner", "owner_listings":[owned]}).json()
        self.assertEqual([s["_id"] for s in result["sources"]], [owned["_id"]])

    def test_owner_chat_receives_only_owner_context(self):
        owned = {"_id":"c"*24, "name":"My PG", "address":"Owner Road",
                 "priceRange":7000, "sharingType":"Single", "gender":"Women"}
        with patch.object(main.rag, "keys", return_value=("test", "test")), \
             patch.object(main.rag, "plan", return_value={"answer":"Own listing", "sources":[]}) as plan, \
             patch.object(main, "index", side_effect=AssertionError("public catalog was read")):
            result = self.client.post("/v1/ask", json={
                "question":"Show my PG", "role":"owner",
                "owner_listings":[owned]}).json()
        self.assertEqual(result["answer"], "Own listing")
        self.assertEqual(plan.call_args.args[4], [owned])
        self.assertEqual(plan.call_args.kwargs["role"], "owner")

    def test_customer_chat_uses_guided_plan_without_flag(self):
        with patch.object(main.rag, "keys", return_value=("test", "test")), \
             patch.object(main.rag, "plan", return_value={"answer": "Two choices", "sources": []}) as plan:
            result = self.client.post("/v1/ask", json={"question": "Show PGs"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["answer"], "Two choices")
        self.assertEqual(plan.call_args.kwargs["role"], "guest")
        self.assertEqual(len(plan.call_args.args[4]), 2)

    def test_vertex_search(self):
        source = public_listings({"success": True, "data": [{
            "_id": "a"*24, "name": "Sample House", "address": "Sample Road",
            "priceRange": 5000, "sharingType": "Double", "gender": "Coliving"}]})[0]
        with patch.object(main, "index", return_value={"mode": "vertex", "rows": [
                {"listing": source, "vector": [1, 0]}]}), patch.object(main, "Vertex") as mock, \
                patch.dict("os.environ", {"INDEX_BUCKET": "test-bucket"}):
            mock.return_value.embed.return_value = [1, 0]
            result = self.client.post("/v1/search", json={"question": "What is the rent?"}).json()
        self.assertEqual(result["sources"][0]["_id"], source["_id"])

