"""Agent Desk. Only serves the loopback interface. No shell commands from the browser."""
import codecs
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import threading
import time
import uuid
import webbrowser

from console_host import Terminal
from screen import Screen
import history

ROOT = Path(__file__).resolve().parent
WEB = ROOT/'web'
TOKEN = secrets.token_urlsafe(32)
NAMES = dict(codex='Codex',grok='Grok Build',claude='Claude Code')
tasks = {}
lock = threading.RLock()
index = {}
scanned = 0

def command(agent):
    if agent not in NAMES:
        raise ValueError('未知工具')
    if os.name != 'nt':
        exe = shutil.which(agent)
        return [exe] if exe else []
    base = history.HOME
    choices = [shutil.which(agent+'.exe'), base/'.local/bin'/(agent+'.exe'),
               base/('.'+agent)/'bin'/(agent+'.exe')]
    if agent=='codex':
        choices.append(base/'AppData/Local/Programs/OpenAI/Codex/bin/codex.exe')
    for f in choices:
        if f and Path(f).is_absolute() and Path(f).is_file():
            return [str(f)]
    # Resolve known npm wrappers directly, keeping the prompt out of cmd.exe.
    wrapper = shutil.which(agent+'.cmd')
    node = shutil.which('node.exe')
    if node:
        for folder in ([Path(wrapper).parent] if wrapper else [])+[base/'AppData/Roaming/npm']:
            entry = folder/'node_modules'/dict(codex='@openai/codex/bin/codex.js',
                claude='@anthropic-ai/claude-code/cli.js',grok='@xai-official/grok/bin/grok.js')[agent]
            if entry.is_file():
                return [node,str(entry)]
    return []

def refresh(force=False):
    global index, scanned
    if force or time.monotonic()-scanned>8 or not scanned:
        index = history.catalog()
        scanned = time.monotonic()

def dimensions(p):
    return max(36,min(240,int(p.get('cols',100)))),max(10,min(90,int(p.get('rows',26))))

def directory(value):
    path = Path(value or ROOT).expanduser()
    if not path.is_absolute() or not path.is_dir():
        raise ValueError('工作目录不存在，请选择有效的绝对路径')
    return path.resolve()

def check_effort(agent, effort):
    allowed = history.DEFAULT_EFFORTS[agent] if agent == 'claude' else history.EFFORT_ORDER
    if effort not in allowed:
        raise ValueError('无效的推理强度')

def effort_command(agent, effort):
    check_effort(agent,effort)
    return ('/model --reasoning=' if agent=='codex' else '/effort ')+effort

def arguments(agent, model, prompt, uid, effort=''):
    args = list(command(agent))
    if not args:
        raise ValueError('请安装 CLI 并登录，然后重启 Agent Desk。已有对话仍可查看。')
    if model:
        if not re.fullmatch(r'[\w][\w.\-:/\[\]]{0,127}',model):
            raise ValueError('模型 ID 无效')
        args += ['--model',model]
    if effort != '':
        check_effort(agent,effort)
        if agent=='codex':
            args += ['-c',f'model_reasoning_effort="{effort}"']
        else:
            args += ['--reasoning-effort' if agent=='grok' else '--effort',effort]
    if uid:
        args += ['resume' if agent=='codex' else '--resume',uid]
    elif agent != 'codex':
        uid = str(uuid.uuid4())
        args += ['--session-id',uid]
    if prompt:
        args += ['--',prompt]
    return args,uid

class Task:
    def __init__(self,p,record):
        agent = record['agent'] if record else p['agent']
        cwd = str(directory(p.get('cwd') or (record and record['cwd'])))
        prompt = p.get('text','').strip()
        if len(prompt)>24000 or '\0' in prompt:
            raise ValueError('启动文本无效或太长，请先打开终端再分段发送')
        model = p.get('model','')
        effort = p.get('effort','')
        args,uid = arguments(agent,model,prompt,record and record['uid'],effort)
        title = record['title'] if record else ' '.join(prompt.split())[:100] or NAMES[agent]+' 终端'
        self.info = dict(id=uuid.uuid4().hex,agent=agent,cwd=cwd,uid=uid,title=title,effort=effort,
                         model=model or (record and record['model']) or '',time=int(time.time()),code=None)
        self.lock = threading.RLock()
        self.input_lock = threading.Lock()
        self.version = 0
        self.screen = Screen(*dimensions(p))
        self.terminal = Terminal(args,cwd,*dimensions(p))
        self.reader = threading.Thread(target=self.drain,daemon=True)
        self.reader.start()
        threading.Thread(target=self.finish,daemon=True).start()

    def drain(self):
        decoder = codecs.getincrementaldecoder('utf-8')('replace')
        try:
            while data := os.read(self.terminal.reader,32768):
                with self.lock:
                    reply = self.screen.feed(decoder.decode(data))
                    self.version += 1
                if reply:
                    self.terminal.write(reply.encode())
        except OSError:
            pass
        finally:
            os.close(self.terminal.reader)

    def finish(self):
        code = self.terminal.finish()
        self.reader.join(3)
        with self.lock:
            self.info['code'] = code
            self.version += 1

    def action(self,op,p):
        if op=='screen':
            with self.lock:
                data = dict(version=self.version,code=self.info['code'])
                if p.get('version') != self.version:
                    data.update(self.screen.snapshot())
                return data
        if self.info['code'] is not None:
            raise ValueError('任务已结束')
        if op=='stop':
            self.terminal.kill()
        elif op=='resize':
            with self.lock:
                size = dimensions(p)
                if size!=(self.screen.w,self.screen.h):
                    self.terminal.change(*size)
                    self.screen.resize(*size)
                    self.version += 1
        elif op in ('key','send','effort'):
            text = effort_command(self.info['agent'],p['text']) if op=='effort' else p['text']
            with self.input_lock:
                if op=='key':
                    self.terminal.write(text.encode())
                else:
                    text = re.sub(r'[\x00-\x09\x0b-\x1f\x7f]','',text.replace('\r\n','\n'))
                    if '\n' in text and not self.screen.paste:
                        raise ValueError('终端暂不支持多行粘贴，请等 CLI 就绪后再试')
                    if self.screen.paste and not text.startswith('/'):
                        text = '\x1b[200~'+text+'\x1b[201~'
                    self.terminal.write(text.encode())
                    time.sleep(.12)
                    self.terminal.write(b'\r')
                    if op=='effort':
                        # Last requested value, not a claim that the CLI accepted it.
                        self.info['effort'] = p['text']
        else:
            raise ValueError('未知操作')
        return {}

def handle(op,p):
    if op=='browse':
        path = directory(p.get('path'))
        folders = sorted((d.name for d in path.iterdir() if not d.name.startswith('.') and d.is_dir()),key=str.lower)
        drives = [l+':\\' for l in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' if os.path.isdir(l+':\\')] if os.name=='nt' else ['/']
        return dict(path=str(path),parent=str(path.parent),folders=folders,drives=drives,sep=os.sep)
    with lock:
        if op=='state':
            refresh(p.get('refresh'))
            return dict(agents={k:bool(command(k)) for k in NAMES},**history.model_options(),
                        cwd=str(ROOT),tasks=[dict(t.info) for t in reversed(tasks.values())],
                        history=[{k:v for k,v in a.items() if k!='file'} for a in
                            sorted(index.values(),key=lambda e:-e['time'])])
        if op in ('history','start'):
            record = None
            if p.get('history'):
                record = index.get(p['history'])
                if not record:
                    raise ValueError('找不到历史会话，请刷新列表')
            if op=='start':
                if record:
                    for t in tasks.values():
                        if t.info['uid']==record['uid'] and t.info['code'] is None:
                            return t.info
                if sum(t.info['code'] is None for t in tasks.values())>=24:
                    raise ValueError('请先关闭不再使用的终端')
                t = Task(p,record)
                tasks[t.info['id']] = t
                return t.info
        else:
            t = tasks.get(p.get('id'))
            if not t:
                raise ValueError('终端已断开，请刷新页面')
            if op=='dismiss':
                if t.info['code'] is not None:
                    del tasks[t.info['id']]
                return {}
    if op=='history' and record:
        return list(history.messages(record['agent'],record['file']))
    return t.action(op,p)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def valid(self):
        return self.headers.get('Host')==self.server.address

    def respond(self,body,mime='application/json',status=200):
        if not isinstance(body,bytes):
            body = json.dumps(body,ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; object-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        files = {'/':'index.html','/app.js':'app.js','/i18n.js':'i18n.js','/app.css':'app.css','/icons.svg':'icons.svg','/desk.svg':'desk.svg','/mark.svg':'mark.svg'}
        key = self.path.split('?')[0]
        if not self.valid() or key not in files:
            return self.send_error(404)
        file = WEB/files[key]
        data = file.read_bytes()
        if key=='/':
            data = data.replace(b'__TOKEN__',TOKEN.encode())
        self.respond(data,{'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[file.suffix])

    def do_POST(self):
        if not self.valid() or self.headers.get('Origin')!='http://'+self.server.address or self.headers.get('X-Desk')!=TOKEN:
            return self.send_error(403)
        try:
            n = int(self.headers['Content-Length'])
            if not 0<n<=500000:
                raise ValueError('请求过大')
            p = json.loads(self.rfile.read(n))
            self.respond(handle(self.path[1:],p))
        except (OSError,ValueError,TypeError,KeyError,AttributeError) as exc:
            self.respond(dict(error=str(exc)),status=400)

def main():
    if os.name == 'nt':
        os.environ.setdefault('HOME',str(history.HOME))
        if history.CODEX.is_dir():
            os.environ.setdefault('CODEX_HOME',str(history.CODEX))
    port = int(os.getenv('DESK_PORT','5178'))
    server = ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.address = '127.0.0.1:'+str(server.server_port)
    url = 'http://'+server.address
    print('Agent Desk  '+url+'   (Ctrl+C to stop)',flush=True)
    if '--open' in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        for t in list(tasks.values()):
            if t.info['code'] is None:
                t.terminal.kill()

if __name__=='__main__':
    main()

