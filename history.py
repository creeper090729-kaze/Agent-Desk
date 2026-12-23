"""Read only the local CLI session indexes and user-visible messages."""
from datetime import datetime
from pathlib import Path
import json
import os
import re
import sqlite3

HOME = Path.home()
CODEX = Path(os.getenv('CODEX_HOME', HOME/'.codex'))
GROK = Path(os.getenv('GROK_HOME', HOME/'.grok'))
CLAUDE = Path(os.getenv('CLAUDE_CONFIG_DIR', HOME/'.claude'))
UUID = re.compile(r'[\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12}')

def read(file):
    try:
        return json.loads(file.read_bytes())
    except (ValueError,OSError):
        return {}

def rows(file, limit=None):
    with file.open('rb') as stream:
        for i,line in enumerate(stream):
            if limit and i>=limit:
                break
            try:
                obj = json.loads(line)
                if isinstance(obj,dict):
                    yield obj
            except ValueError:
                pass

EFFORT_ORDER = ('none','minimal','low','medium','high','xhigh','max')
COMMON = ('low','medium','high','xhigh')
DEFAULT_EFFORTS = dict(codex=COMMON,grok=COMMON,claude=COMMON+('max',))

def effort_levels(agent, info):
    if not isinstance(info,dict):
        return DEFAULT_EFFORTS[agent]
    options = (info.get('supported_reasoning_levels') or info.get('reasoning_effort_options')
               or info.get('supported_reasoning_efforts') or [])
    if not isinstance(options,list):
        return DEFAULT_EFFORTS[agent]
    values = [v.get('effort') or v.get('id') if isinstance(v,dict) else v for v in options]
    levels = DEFAULT_EFFORTS[agent] if agent=='claude' else EFFORT_ORDER
    return tuple(level for level in levels if level in values) or DEFAULT_EFFORTS[agent]

def model_options():
    # Only expose IDs and recognized effort levels, never the whole cache.
    codex = read(CODEX/'models_cache.json').get('models',[])
    grok = read(GROK/'models_cache.json').get('models',{})
    efforts = {agent:{'':levels} for agent,levels in DEFAULT_EFFORTS.items()}
    for m in codex:
        if isinstance(m,dict) and m.get('slug') and m.get('visibility')!='hide':
            efforts['codex'][m['slug']] = effort_levels('codex',m)
    if isinstance(grok,dict):
        for name,m in grok.items():
            info = m.get('info',m) if isinstance(m,dict) else {}
            efforts['grok'][name] = effort_levels('grok',info)
    models = {agent:[k for k in mapping if k] for agent,mapping in efforts.items()}
    models['claude'] = ['sonnet','opus','haiku']
    return dict(models=models,efforts=efforts)

def content(value):
    if isinstance(value,str):
        return value.strip()
    return '\n'.join(a.get('text','') for a in value or [] if isinstance(a,dict) and
                     a.get('type') in ('text','input_text','output_text')).strip()

def messages(agent, file, limit=None):
    for obj in rows(file,limit):
        if agent == 'codex':
            if obj.get('type') != 'response_item':
                continue
            msg = obj.get('payload',{})
            if msg.get('type') != 'message':
                continue
        elif agent == 'grok':
            if obj.get('synthetic_reason'):
                continue
            msg = obj
        else:
            if obj.get('isMeta') or obj.get('isSidechain'):
                continue
            msg = obj.get('message',{})
        if not isinstance(msg,dict):
            continue
        role = msg.get('role',msg.get('type'))
        if role not in ('user','assistant'):
            continue
        text = content(msg.get('content'))
        if not text or (role=='user' and text.startswith(('<environment_context>', '<permissions instructions>',
                '<codex_internal_context', '# AGENTS.md instructions','<local-command-caveat>', '<system-reminder>'))):
            continue
        yield dict(role=role,text=text)

def catalog():
    found = {}
    try:
        titles = {r.get('id'):r.get('thread_name') for r in rows(CODEX/'session_index.jsonl')}
    except OSError:
        titles = {}
    def add(agent, uid, cwd, title, model, stamp, file):
        if not (isinstance(uid,str) and UUID.fullmatch(uid) and cwd and file.is_file()):
            return
        root = {'grok':GROK/'sessions','claude':CLAUDE/'projects','codex':CODEX/'sessions'}[agent]
        if not file.resolve().is_relative_to(root.resolve()) or file.suffix != '.jsonl':
            return
        if agent == 'codex':
            title = titles.get(uid) or title
        if not title:
            title = next((m['text'] for m in messages(agent,file,50) if m['role']=='user'),None)
        if not title:
            return
        key = agent+'-'+uid
        found[key] = dict(id=key,agent=agent,uid=uid,cwd=cwd.removeprefix('\\\\?\\'),
                          title=' '.join(title[:160].split()),model=model or '',time=int(stamp),file=file)

    dbfiles = sorted(CODEX.glob('state_*.sqlite'),key=lambda f:f.stat().st_mtime, reverse=True)
    indexed = False
    if dbfiles:
        try:
            db = sqlite3.connect(dbfiles[0].as_uri()+'?mode=ro',uri=True,timeout=.2)
            try:
                for uid,cwd,title,model,stamp,path in db.execute(
                    'SELECT id,cwd,title,model,updated_at,rollout_path FROM threads WHERE archived=0 AND agent_role IS NULL'):
                    if path:
                        add('codex',uid,cwd,title,model,stamp,Path(path.removeprefix('\\\\?\\')))
                indexed = True
            finally:
                db.close()
        except (sqlite3.Error,OSError,ValueError):
            pass
    if not indexed:
        for file in (CODEX/'sessions').glob('**/rollout-*.jsonl'):
            try:
                info = next(rows(file,1),{}).get('payload',{})
                add('codex',info.get('id'),info.get('cwd'),None,None,file.stat().st_mtime,file)
            except (OSError,ValueError):
                pass
    for file in (GROK/'sessions').glob('*/*/summary.json'):
        try:
            obj = read(file)
            info = obj.get('info',{})
            stamp = datetime.fromisoformat(re.sub(r'(\.\d{6})\d+',r'\1',obj['updated_at']).replace('Z','+00:00')).timestamp() if obj.get('updated_at') else file.stat().st_mtime
            add('grok', info.get('id'),info.get('cwd'),obj.get('session_summary'),
                obj.get('current_model_id'),stamp,file.with_name('chat_history.jsonl'))
        except (ValueError,OSError,AttributeError,TypeError):
            pass
    for file in (CLAUDE/'projects').glob('*/*.jsonl'):
        try:
            if not UUID.fullmatch(file.stem):
                continue
            cwd = model = None
            for obj in rows(file,40):
                cwd = cwd or obj.get('cwd')
                if obj.get('type')=='assistant':
                    model = obj.get('message',{}).get('model')
                if cwd and model: break
            add('claude',file.stem,cwd,None,model,file.stat().st_mtime,file)
        except (OSError,ValueError,AttributeError):
            pass
    return found
