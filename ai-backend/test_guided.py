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
                      discovery=True,area="Missing",answer="Which area?")
        post.side_effect=[response(intent),response({**intent,"area":"Whitefield"}),
                          response(dict(answer="The best match",picks=[1]))]
        first = rag.plan("cheapes pg for woman",[],"",[],homes,4)
        self.assertEqual(first,dict(answer="Which area?",sources=[]))
        history = [dict(question="cheapes pg for woman",answer=first["answer"])]
        reply = rag.plan("Whitefield",[],"",history,homes,4)
        self.assertEqual([s["_id"] for s in reply["sources"]],["2"])
        payload=post.call_args.kwargs["json"]["contents"][0]["parts"][0]["text"]
        self.assertEqual(json.loads(payload)["conversation"],history)
