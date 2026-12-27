import unittest
from unittest.mock import patch

import rag
from search_rules import matching_listings
from test_guided import response


class ExactSearchTests(unittest.TestCase):
    def setUp(self):
        self.homes = [
            dict(_id="a", gender="Women", name="One", priceRange=6000,
                 sharingType="Single", address="Whitefield"),
            dict(_id="b", gender="Women", name="Two", priceRange=5000,
                 sharingType="Double", address="Brookefield"),
            dict(_id="c", gender="Gents", name="Three", priceRange=4000,
                 sharingType="Single", address="Whitefield"),
        ]

    def test_all_constraints_apply_before_ranking(self):
        results = matching_listings(self.homes, category="Women", area="Whitefield",
                                    sharing="Single", max_rent=7000)
        self.assertEqual([home["_id"] for home in results], ["a"])

    def test_unknown_area_is_not_silently_ignored(self):
        results = matching_listings(self.homes, category="Women", area="Unknown Place",
                                    sharing="Missing", max_rent=0)
        self.assertEqual(results, [])

    @patch.object(rag, "search")
    @patch.object(rag.client, "post")
    def test_faiss_receives_only_eligible_listings(self, post, search):
        plan = dict(action="search", position=0, answer="", category="Women",
                    area="Any", sharing="Missing", max_rent=7000,
                    goal="a quiet room", discovery=True)
        post.side_effect = [response(plan), response({"answer":"Two options", "picks":[1]})]
        search.side_effect = lambda catalog, allowed, question: [row["listing"] for row in allowed]
        rag.plan("a quiet room for women under 7000 anywhere", [], "", [], self.homes, 4)
        allowed = search.call_args.args[1]
        self.assertEqual([row["listing"]["_id"] for row in allowed], ["a", "b"])

    @patch.object(rag, "search")
    @patch.object(rag.client, "post")
    def test_alternatives_are_labeled_and_keep_other_constraints(self, post, search):
        plan = dict(action="search", position=0, answer="", category="Women",
                    area="Unknown Place", sharing="Single", max_rent=7000,
                    goal="single room", discovery=True)
        post.return_value = response(plan)
        result = rag.plan("Women single in Unknown Place", [], "", [], self.homes, 4)
        self.assertIn("other areas", result["answer"])
        self.assertEqual([source["_id"] for source in result["sources"]], ["a"])
        search.assert_not_called()


if __name__ == "__main__":
    unittest.main()
