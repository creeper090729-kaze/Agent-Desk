
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import server
import history
from screen import Screen

class DeskTests(unittest.TestCase):
    def test_arguments(self):
        prompt = '--help & echo 你好'
        with patch.object(server,'command',return_value=['cli']):
            args,uid = server.arguments('codex','model-1',prompt,None)
            self.assertEqual(args,['cli','--model','model-1','--',prompt])
            self.assertIsNone(uid)
            for agent in ['grok','claude']:
                args,uid = server.arguments(agent,'','',None)
                self.assertTrue(history.UUID.fullmatch(uid))
                self.assertEqual(args,['cli','--session-id',uid])
                self.assertEqual(server.arguments(agent,'','',uid)[0],['cli','--resume',uid])
            self.assertEqual(server.arguments('codex','','',uid)[0],['cli','resume',uid])
            with self.assertRaises(ValueError):
                server.arguments('codex','--flag',prompt,None)

    def test_effort(self):
        uid='00000000-0000-0000-0000-000000000000'
        with patch.object(server,'command',return_value=['cli']):
            for agent,flags,command in [
                ('codex',['-c','model_reasoning_effort="high"'],'/model --reasoning=high'),
                ('grok',['--reasoning-effort','high'],'/effort high'),
                ('claude',['--effort','high'],'/effort high')
            ]:
                resume='resume' if agent=='codex' else '--resume'
                args,_=server.arguments(agent,'model','hello',uid,'high')
                self.assertEqual(args,['cli','--model','model',*flags,resume,uid,'--','hello'])
                self.assertEqual(server.effort_command(agent,'high'),command)
                with self.assertRaises(ValueError):
                    server.arguments(agent,'','',None,'high --extra')
                with self.assertRaises(ValueError):
                    server.effort_command(agent,'high\n/clear')
            with self.assertRaises(ValueError):
                server.effort_command('claude','none')

    def test_model_effort_options(self):
        codex={'models':[dict(slug='a',supported_reasoning_levels=[
            dict(effort='high'),dict(effort='low'),dict(effort='invalid')])]}
        grok={'models':{'b':dict(info={'reasoning_effort_options':['medium','max']},api_key='unrelated')}}
        with patch.object(history,'read',side_effect=[codex,grok]):
            options=history.model_options()
        self.assertNotIn('unrelated',json.dumps(options))
        self.assertEqual(options['efforts']['codex']['a'],('low','high'))
        self.assertEqual(options['efforts']['grok']['b'],('medium','max'))
        self.assertEqual(options['efforts']['claude'][''][-1],'max')

    def test_screen(self):
        s=Screen(10,3)
        s.feed('abc\r\n你好\x1b[')
        self.assertEqual(s.feed('6n'),'\x1b[2;5R')
        s.feed('\x1b[1;1H\x1b[2K\x1b[31mtest\x1b[m')
        snap=s.snapshot()
        self.assertEqual(snap['lines'][0][0][1],'test')
        self.assertEqual(snap['lines'][1][0][1],'你好')
        s.feed('\x1b[?1049hnew\x1b[?1049l')
        self.assertEqual(s.snapshot(),snap)
        s.resize(12,4)
        self.assertEqual(len(s.snapshot()['lines']),4)

    def test_history_public_messages(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'chat.jsonl'
            for agent,objs in [
                ('grok',[dict(type='user',synthetic_reason='internal',content='x'),dict(type='assistant',content='ok')]),
                ('codex',[dict(type='response_item',payload=dict(type='reasoning',content='x')),
                          dict(type='response_item',payload=dict(type='message',role='assistant',content=[dict(type='output_text',text='ok')]))]),
                ('claude',[dict(type='user',message=dict(role='user',content=[dict(type='tool_result',content='x')])),
                           dict(type='assistant',message=dict(role='assistant',content=[dict(type='text',text='ok')]))])]:
                p.write_text('\n'.join(map(json.dumps,objs))+'\n{')
                self.assertEqual(list(history.messages(agent,p)),[dict(role='assistant',text='ok')])

    def test_http(self):
        class Client:
            address='127.0.0.1:5178'
            def makefile(self,*args):return io.BytesIO(self.data)
            def sendall(self,data):self.reply+=data
            def check(self,origin,token,host='127.0.0.1:5178'):
                self.reply=b''
                self.data=(f'POST /state HTTP/1.0\r\nHost: {host}\r\nOrigin: {origin}\r\nX-Desk: {token}\r\nContent-Length: 2\r\n\r\n'+'{}').encode()
                server.Handler(self,('127.0.0.1',0),self)
                return int(self.reply.split()[1])
        c=Client()
        with patch.object(server,'handle',return_value={}):
            self.assertEqual(c.check('http://'+c.address,server.TOKEN),200)
            self.assertEqual(c.check('http://'+c.address,'wrong'),403)
            self.assertEqual(c.check('http://example.com',server.TOKEN),403)
            self.assertEqual(c.check('http://'+c.address,server.TOKEN,'example.com'),403)

if __name__=='__main__':
    unittest.main()
