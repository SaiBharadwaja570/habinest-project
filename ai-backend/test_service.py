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

    def test_filtered_citations(self):
        with patch.dict("os.environ", {"INDEX_BUCKET": ""}):
            result = self.client.post("/v1/ask", json={"question": "Double", "max_rent": 6000}).json()
        self.assertEqual(len(result["sources"]), 1)
        source = result["sources"][0]
        self.assertEqual(source["path"], "/" + "a"*24)
        self.assertIn("[1]", result["answer"])
        self.assertNotIn("ratings", source)
        self.assertNotIn("owner", source)

    def test_empty_and_invalid(self):
        result = self.client.post("/v1/ask", json={"question": "xyz"}).json()
        self.assertEqual(result["sources"], [])
        self.assertEqual(self.client.post("/v1/search", json={"question": "   "}).status_code, 422)
        self.assertEqual(self.client.post("/v1/search", json={"question": "PG", "limit": 100}).status_code, 422)

    def test_shortlist_scope(self):
        result = self.client.post("/v1/search", json={
            "question": "Compare costs", "listing_ids": ["b"*24]}).json()
        self.assertEqual([s["_id"] for s in result["sources"]], ["b"*24])

    def test_vertex_flow(self):
        source = public_listings({"success": True, "data": [{
            "_id": "a"*24, "name": "Sample House", "address": "Sample Road",
            "priceRange": 5000, "sharingType": "Double", "gender": "Coliving"}]})[0]
        with patch.object(main, "index", return_value={"mode": "vertex", "rows": [
                {"listing": source, "vector": [1, 0]}]}), patch.object(main, "Vertex") as mock, \
                patch.dict("os.environ", {"INDEX_BUCKET": "test-bucket"}):
            mock.return_value.embed.return_value = [1, 0]
            mock.return_value.answer.return_value = "The rent is 5000 [1]."
            result = self.client.post("/v1/ask", json={"question": "What is the rent?"}).json()
        self.assertEqual(result["answer"], "The rent is 5000 [1].")
        self.assertEqual(result["sources"][0]["_id"], source["_id"])


    def test_faiss_chain(self):
        import rag
        rag.build.cache_clear()
        rag.vectors.clear()
        rag.query_vector.cache_clear()
        with patch.object(rag,"keys",return_value=("test","test")), patch.object(rag.client,"post") as post:
            def send(url,headers,json):
                from unittest.mock import Mock
                response=Mock()
                if "voyageai" in url:
                    values=[[1,0],[0,1]] if json["input_type"]=="document" else [[0,1]]
                    body={"data":[{"index":i,"embedding":v} for i,v in enumerate(values)]}
                else:
                    body={"candidates":[{"content":{"parts":[{"text":"Rent is 8000 [1]."}]}}]}
                response.json.return_value=body
                return response
            post.side_effect=send
            for _ in range(2):
                data=self.client.post("/v1/ask",json={"question":"find a room"}).json()
                self.assertEqual(data["sources"][0]["priceRange"],8000)
                self.assertEqual(data["answer"],"Rent is 8000 [1].")
                self.assertIn("Gemini",data["engine"])
            self.assertEqual(post.call_count,4)
        rag.build.cache_clear()
        rag.vectors.clear()
        rag.query_vector.cache_clear()

