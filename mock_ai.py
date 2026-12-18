import json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
REQS=[]
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def _c(self,code,body=None):
        self.send_response(code)
        for k,v in {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Jarvis-Pass','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'}.items(): self.send_header(k,v)
        self.end_headers()
        if body is not None: self.wfile.write(json.dumps(body).encode())
    def do_OPTIONS(self): self._c(204)
    def do_POST(self):
        b=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        REQS.append({'pass':self.headers.get('X-Jarvis-Pass'),'body':b})
        if self.headers.get('X-Jarvis-Pass')=='bad': return self._c(401,{'error':'Wrong passcode.'})
        import datetime
        tm=(datetime.date.today()+datetime.timedelta(days=1)).isoformat()
        props=[{'type':'task','title':'Revise optics','priority':'High','category':'Education','due':tm,'repeat':'none'},
               {'type':'goal','title':'Finish mock tests','category':'Education','horizon':'Medium-term','milestones':['Test 1','Test 2']},
               {'type':'task','title':'<img src=x onerror=window.__xss=1>','priority':'Nuclear','due':'garbage'}]
        self._c(200,{'reply':'Here is a **plan** for you.\n- Start with optics.\n```proposals\n'+json.dumps(props)+'\n```'})
srv=ThreadingHTTPServer(('127.0.0.1',8124),H); threading.Thread(target=srv.serve_forever,daemon=True).start()
