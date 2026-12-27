import json
from unittest import TestCase
from unittest.mock import Mock, patch
import rag


def response(data):
    res = Mock()
    res.json.return_value = {"candidates":[{"content":{"parts":[{"text":json.dumps(data)}]}}]}
    return res


class GuidedSearch(TestCase):
    @patch.object(rag,"keys",return_value=("mock","mock"))
    @patch.object(rag.client,"post")
    def test_clarify_then_choose(self, post, keys):
        homes = [dict(_id=str(i), gender=g, name=str(i), priceRange=p,
                      sharingType="Double", address=a)
                 for i,(g,p,a) in enumerate([("Gents",1550,"Whitefield"),
                     ("Women",5000,"Brookefield"),("Women",6000,"Whitefield")])]
        intent = dict(action="search",position=0,category="Women",goal="cheapest",
                      discovery=True,area="Missing",sharing="Missing",max_rent=0,
                      answer="Which area?")
        post.side_effect=[response(intent),response(dict(answer="One option",picks=[1])),
                          response({**intent,"area":"Whitefield"}),
                          response(dict(answer="The best match",picks=[1]))]
        first = rag.plan("cheapes pg for woman",[],"",[],homes,4)
        self.assertEqual([s["_id"] for s in first["sources"]],["1"])
        self.assertIn("area",first["answer"])
        history = [dict(question="cheapes pg for woman",answer=first["answer"])]
        reply = rag.plan("Whitefield",[],"",history,homes,4)
        self.assertEqual([s["_id"] for s in reply["sources"]],["2"])
        payload=post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"]
        self.assertEqual(json.loads(payload)["conversation"],history)

    @patch.object(rag, "search")
    @patch.object(rag.client, "post")
    def test_owner_uses_own_record_without_public_vector_search(self, post, search):
        home = dict(_id="a"*24, gender="Women", name="Owner PG", priceRange=6000,
                    sharingType="Double", address="Whitefield")
        intent = dict(action="search", position=0, answer="", category="Missing",
                      area="Missing", sharing="Missing", max_rent=0,
                      goal="rent of my PG", discovery=True)
        post.side_effect=[response(intent),response(dict(answer="Rent is ₹6000",picks=[1]))]
        result=rag.plan("What is the rent of my PG?", [], "", [], [home], 4, role="owner")
        self.assertEqual([s["_id"] for s in result["sources"]], [home["_id"]])
        search.assert_not_called()
