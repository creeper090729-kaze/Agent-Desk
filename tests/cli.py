
"""Manual smoke test. Launch real CLIs without sending any prompts."""
import os,sys,time,pathlib,tempfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent.parent))
import server
with tempfile.TemporaryDirectory(dir='.',ignore_cleanup_errors=True) as temp:
    path=str(pathlib.Path(temp).resolve())
    os.mkdir(path+'/.codex')
    os.environ.update(HOME=path,USERPROFILE=path,CODEX_HOME=path+'/.codex',GROK_HOME=path+'/.grok',CLAUDE_CONFIG_DIR=path+'/.claude')
    for name in server.NAMES:
        if not server.command(name):
            continue
        t=server.Task({'agent':name,'cwd':path},None)
        try:
            time.sleep(3)
            snap=t.action('screen',{})
            print(name,snap['code'],snap['version'])
            lines=[''.join(v for _,v in row) for row in snap['scroll']+snap['lines']]
            print('\n'.join(line[:100] for line in lines if line)[:750])
        finally:
            t.terminal.kill()
            time.sleep(.35)
            print('exit',t.info['code'])
