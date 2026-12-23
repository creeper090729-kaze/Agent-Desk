
"""In-memory HTTP requests for UI tests in environments without loopback."""
import sys
import io
import json
import base64
import pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent))
import server

# Exercise the real terminal with a harmless CLI instead of submitting model requests.
import tempfile
import history
import uuid
tmp = tempfile.TemporaryDirectory()
home = pathlib.Path(tmp.name)
history.CODEX = home/'codex'
history.CLAUDE = home/'claude'
history.GROK = home/'grok'
history.model_options = lambda: dict(
    models=dict(codex=['test-model'],grok=['test-grok'],claude=['sonnet']),
    efforts={k:{'':levels} for k,levels in history.DEFAULT_EFFORTS.items()})
for a in ['codex','grok','claude']:
    uid = str(uuid.uuid4())
    if a == 'codex':
        f=history.CODEX/'sessions'/('rollout-'+uid+'.jsonl')
        objs=[dict(type='session_meta',payload=dict(id=uid,cwd=str(home))),
              dict(type='response_item',payload=dict(type='message',role='user',content=[dict(type='input_text',text='hello')]))]
    elif a == 'claude':
        f=history.CLAUDE/'projects'/'sample'/(uid+'.jsonl')
        objs=[dict(type='user',cwd=str(home),message=dict(role='user',content='hello'))]
    else:
        f=history.GROK/'sessions'/'sample'/uid/'chat_history.jsonl'
        f.parent.mkdir(parents=True)
        f.with_name('summary.json').write_text(json.dumps(dict(info=dict(id=uid,cwd=str(home)),session_summary='hello')))
        objs=[dict(type='user',content='hello')]
    f.parent.mkdir(parents=True,exist_ok=True)
    f.write_text('\n'.join(map(json.dumps,objs)))
server.command = lambda a:[sys.executable,'-u','-c','import sys;print("READY",*sys.argv[1:]);exec("while True: print(repr(input()))")']

class Local:
    address = '127.0.0.1:5178'
    def makefile(self,*args):
        return self.src
    def sendall(self,data):
        self.dest.write(data)
    def run(self,path,body):
        data = body.encode() if body else b''
        method = 'POST' if body else 'GET'
        head = [f'{method} {path} HTTP/1.0',f'Host: {self.address}',f'Origin: http://{self.address}',
                f'X-Desk: {server.TOKEN}',f'Content-Length: {len(data)}','','']
        self.src = io.BytesIO('\r\n'.join(head).encode()+data)
        self.dest = io.BytesIO()
        server.Handler(self,('127.0.0.1',0),self)
        headers,body = self.dest.getvalue().split(b'\r\n\r\n',1)
        return dict(status=int(headers.split()[1]),data=base64.b64encode(body).decode())

for line in sys.stdin:
    print(json.dumps(Local().run(*json.loads(line))),flush=True)
