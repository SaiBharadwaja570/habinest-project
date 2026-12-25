import unittest
from unittest.mock import patch
import numpy as np
import rag
import main

class Refresh(unittest.TestCase):
    def test_owner_lifecycle(self):
        rows=[]
        a=dict(_id="a"*24,name="One",gender="Women",sharingType="Double",address="Whitefield",priceRange=6000)
        b={**a,"_id":"b"*24,"name":"Two"}
        calls=[]
        def vectors(texts,kind):
            calls.append(len(texts))
            return np.ones((len(texts),256),dtype="float32")
        with patch.dict("os.environ",{"LIVE_CATALOG":"http://localhost/api/pg"}),patch.object(main,"_index",None),patch.object(main,"_loaded",0),patch.object(main,"monotonic",side_effect=iter(range(10,150,10))),patch.object(main.httpx,"get") as get,patch.object(rag,"keys",return_value=("test","test")),patch.object(rag,"embed",side_effect=vectors):
            get.return_value.json.return_value={"success":True,"data":rows}
            rag.build.cache_clear()
            rag.vectors.clear()
            rows.append(a)
            self.assertEqual(main.ready()["vectors"],1)
            rows.append(b)
            self.assertEqual(main.ready()["vectors"],2)
            b["priceRange"]=9000
            self.assertEqual(main.ready()["vectors"],2)
            self.assertEqual(main.index()["rows"][1]["listing"]["priceRange"],9000)
            rows.pop()
            self.assertEqual(main.ready()["vectors"],1)
            self.assertEqual(calls,[1,1,1])
