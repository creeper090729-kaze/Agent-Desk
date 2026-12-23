"""Small VT screen for CLI menus, input, scrollback and reconnects."""
import re
import unicodedata
from collections import deque
from itertools import groupby

CONTROL = re.compile(r'\x1b(?:\[([0-?]*)[ -/]*([@-~])|[\]P_^].*?(?:\x07|\x1b\\)|[()][A-Za-z0-9]|[^\[\]P_^()])', re.S)
BLANK = (' ', '')
COLORS = ('55575c','ff8888','8fdca7','f6d282','87baff','c6a2ff','7bd9da','e3e4e8',
          '9497a3','ff9494','a1e5ac','ffd78a','96c6ff','d4b4ff','91f0ec','ffffff')

def color(n):
    if 0 <= n < 16:
        return COLORS[n]
    if 16 <= n <= 231:
        return ''.join('%02x' % ((0,95,135,175,215,255)[(n-16)//m % 6]) for m in (36,6,1))
    return ('%02x' % min(255,max(0,8+10*(n-232)))) * 3

def runs(row):
    end = len(row)
    while end and row[end-1] == BLANK:
        end -= 1
    return [[style, ''.join(item[0] for item in part)]
            for style, part in groupby(row[:end], key=lambda a:a[1])]

class Screen:
    def __init__(self, width, height):
        self.x = self.y = 0
        self.lines = []
        self.scroll = deque(maxlen=600)
        self.saved = (0,0)
        self.pending = self.style = self.fg = self.bg = ''
        self.bold = self.inverse = self.paste = False
        self.visible = self.wrap = True
        self.alt = None
        self.resize(width, height)

    def resize(self, width, height):
        self.w, self.h = width, height
        self.top, self.bottom = 0, height-1
        self.lines = [(r+[BLANK]*width)[:width] for r in self.lines[:height]]
        self.lines.extend([BLANK]*width for _ in range(height-len(self.lines)))
        self.bound()

    def bound(self):
        self.x = min(self.w-1,max(0,self.x))
        self.y = min(self.h-1,max(0,self.y))

    def shift(self, start, reverse=False):
        if start > self.bottom:
            return
        old = self.lines.pop(self.bottom if reverse else start)
        if not reverse and start == 0 and self.alt is None:
            self.scroll.append(runs(old))
        self.lines.insert(start if reverse else self.bottom, [BLANK]*self.w)

    def down(self):
        if self.y == self.bottom:
            self.shift(self.top)
        else:
            self.y = min(self.h-1,self.y+1)

    def sgr(self, args):
        it = iter(args)
        for n in it:
            if n == 0:
                self.fg = self.bg = ''
                self.bold = self.inverse = False
            elif n in (1,22): self.bold = n == 1
            elif n in (7,27): self.inverse = n == 7
            elif n == 39: self.fg = ''
            elif n == 49: self.bg = ''
            elif 30 <= n <= 37 or 90 <= n <= 97: self.fg = color(n%10+8*(n>89))
            elif 40 <= n <= 47 or 100 <= n <= 107: self.bg = color(n%10+8*(n>99))
            elif n in (38,48):
                mode = next(it,0)
                if mode == 5: value = color(next(it,7))
                elif mode == 2: value = ''.join('%02x' % min(255,next(it,0)) for _ in range(3))
                else: continue
                if n == 38: self.fg = value
                else: self.bg = value
        a,b = self.fg,self.bg
        if self.inverse: a,b = b or '1c1e22',a or 'dedfe3'
        self.style = f'{a},{b},{int(self.bold)}' if a or b or self.bold else ''

    def csi(self, params, code):
        args = [int(p) if p.isdecimal() and len(p)<7 else 0 for p in params.lstrip('?>!').split(';')]
        k = args[0]
        n = k or 1
        if code == 'm':
            self.sgr(args)
            return
        if code in 'lh':
            on = code == 'h'
            for mode in args:
                if mode == 25: self.visible = on
                if mode == 7: self.wrap = on
                if mode == 2004: self.paste = on
                if mode in (1049,47,1047):
                    if on and self.alt is None:
                        self.alt = self.lines,self.x,self.y
                        self.lines = []
                        self.x = self.y = 0
                    elif not on and self.alt is not None:
                        self.lines,self.x,self.y = self.alt
                        self.alt = None
                    self.resize(self.w,self.h)
            return
        if code in 'Hf': self.y,self.x = n-1,(args[1] if len(args)>1 else 1)-1
        elif code in 'G`': self.x = n-1
        elif code == 'd': self.y = n-1
        elif code == 'A': self.y -= n
        elif code in 'Be': self.y += n
        elif code in 'Ca': self.x += n
        elif code == 'D': self.x -= n
        elif code in 'EF':
            self.x = 0
            self.y += n if code=='E' else -n
        elif code == 's': self.saved = self.x,self.y
        elif code == 'u': self.x,self.y = self.saved
        elif code == 'r':
            self.top = min(n-1,self.h-1)
            self.bottom = max(self.top,min(self.h,args[1] if len(args)>1 else self.h)-1)
            self.x = self.y = 0
        elif code in 'STLM':
            for _ in range(min(self.h,n)):
                self.shift(self.top if code in 'ST' else self.y, code in 'TL')
        elif code in 'KJ':
            if code == 'J' and k == 3:
                self.scroll.clear()
                return
            for i in range(self.h):
                if i != self.y and (code=='K' or (i<self.y and k==0) or (i>self.y and k==1)):
                    continue
                lo = self.x if i==self.y and k==0 else 0
                hi = min(self.w,self.x+1) if i==self.y and k==1 else self.w
                self.lines[i][lo:hi] = [BLANK]*(hi-lo)
        elif code in 'PX@':
            r = self.lines[self.y]
            n = min(n,self.w-self.x)
            if code=='P': r[self.x:] = r[self.x+n:]+[BLANK]*n
            if code=='X': r[self.x:self.x+n] = [BLANK]*n
            if code=='@': r[self.x:] = [BLANK]*n+r[self.x:self.w-n]
        elif code == 'n' and k == 6:
            return f'\x1b[{self.y+1};{min(self.x+1,self.w)}R'
        elif code == 'c': return '\x1b[?1;2c'
        self.bound()

    def feed(self, text):
        text = self.pending+text
        self.pending = reply = ''
        i = 0
        while i<len(text):
            char = text[i]
            if char == '\x1b':
                m = CONTROL.match(text,i)
                if not m:
                    self.pending = text[i:i+8192]
                    break
                if m[2]: reply += self.csi(m[1],m[2]) or ''
                elif m[0] == '\x1b7': self.saved = self.x,self.y
                elif m[0] == '\x1b8': self.x,self.y = self.saved; self.bound()
                elif m[0] == '\x1bM':
                    if self.y == self.top: self.shift(self.top,True)
                    else: self.y = max(0,self.y-1)
                elif m[0].startswith('\x1b]11;?'): reply += '\x1b]11;rgb:1919/1919/1919\x07'
                i = m.end()
                continue
            i += 1
            if char == '\r': self.x = 0
            elif char == '\n': self.down()
            elif char == '\b': self.x = max(0,self.x-1)
            elif char == '\t': self.x = min(self.w-1,(self.x//8+1)*8)
            elif char >= ' ':
                if unicodedata.combining(char) or char in '\ufe0f\u200d':
                    continue
                width = 2 if unicodedata.east_asian_width(char) in 'WF' else 1
                if self.x+width > self.w:
                    if self.wrap:
                        self.x = 0
                        self.down()
                    else: self.x = self.w-width
                r = self.lines[self.y]
                r[self.x] = char,self.style
                if width==2: r[self.x+1] = '',self.style
                self.x += width
        return reply

    def snapshot(self):
        return dict(lines=[runs(r) for r in self.lines], scroll=list(self.scroll) if self.alt is None else [],
                    cursor=[min(self.w-1,self.x),self.y] if self.visible else None)
