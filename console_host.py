"""Local interactive process with a UTF-8 byte stream."""
import os
import subprocess
import threading
import sys

# Redirected parent handles can survive CreateProcess on Windows. Reopen the
# attached pseudoconsole so the CLI always sees real terminal handles.
if __name__ == '__main__' and os.name == 'nt':
    with open('CONIN$', 'rb', 0) as cin, open('CONOUT$', 'wb', 0) as cout:
        try:
            sys.exit(subprocess.call(sys.argv[1:], stdin=cin, stdout=cout, stderr=cout))
        except OSError as exc:
            cout.write(str(exc).encode())
            sys.exit(1)

if os.name == 'nt':
    import ctypes as c
    from ctypes import wintypes as w
    import msvcrt

    class Startup(c.Structure):
        _fields_ = [('cb', w.DWORD), ('reserved', w.LPWSTR), ('desktop', w.LPWSTR),
                    ('title', w.LPWSTR), ('params', w.DWORD * 8), ('show', w.WORD),
                    ('size', w.WORD), ('extra', w.LPVOID), ('handles', w.HANDLE * 3),
                    ('attrs', w.LPVOID)]

    class Process(c.Structure):
        _fields_ = [('process', w.HANDLE), ('thread', w.HANDLE),
                    ('pid', w.DWORD), ('tid', w.DWORD)]

    kernel = c.WinDLL('kernel32', use_last_error=True)
    P, H, D, S = w.LPVOID, w.HANDLE, w.DWORD, c.c_size_t

    def api(name, *args):
        fn = getattr(kernel, name)
        fn.argtypes = args
        fn.restype = c.c_long
        return fn

    def checked(ok):
        if not ok:
            raise c.WinError(c.get_last_error())

    create = api('CreatePseudoConsole', D, H, H, D, P)
    resize = api('ResizePseudoConsole', H, D)
    close = api('ClosePseudoConsole', H)
    init = api('InitializeProcThreadAttributeList', P, D, D, P)
    update = api('UpdateProcThreadAttribute', P, D, S, P, S, P, P)
    delete = api('DeleteProcThreadAttributeList', P)
    launch = api('CreateProcessW', w.LPCWSTR, w.LPWSTR, P, P, w.BOOL, D, P, w.LPCWSTR, P, P)
    release = api('CloseHandle', H)
    terminate = api('TerminateProcess', H, D)
    wait = api('WaitForSingleObject', H, D)
    status = api('GetExitCodeProcess', H, P)

    class Terminal:
        def __init__(self, args, cwd, cols, rows):
            self.lock = threading.RLock()
            self.pc = H()
            self.proc = Process()
            inp, self.writer = os.pipe()
            self.reader, out = os.pipe()
            try:
                hr = create(cols | rows << 16, msvcrt.get_osfhandle(inp),
                            msvcrt.get_osfhandle(out), 0, c.byref(self.pc))
                if hr:
                    raise OSError('ConPTY: %08x' % (hr & 0xffffffff))
                n = S()
                init(None, 1, 0, c.byref(n))
                buf = c.create_string_buffer(n.value)
                checked(init(buf, 1, 0, c.byref(n)))
                try:
                    checked(update(buf, 0, 0x20016, self.pc, c.sizeof(H), None, None))
                    si = Startup()
                    si.cb = c.sizeof(si)
                    si.attrs = c.addressof(buf)
                    args = [sys.executable, '-I', os.path.abspath(__file__), *args]
                    cmd = c.create_unicode_buffer(subprocess.list2cmdline(args))
                    checked(launch(args[0], cmd, None, None, False, 0x80000,
                                   None, cwd, c.byref(si), c.byref(self.proc)))
                    release(self.proc.thread)
                finally:
                    delete(buf)
            except Exception:
                if self.pc:
                    close(self.pc)
                os.close(self.reader)
                os.close(self.writer)
                raise
            finally:
                os.close(inp)
                os.close(out)

        def change(self, cols, rows):
            with self.lock:
                if self.pc and resize(self.pc, cols | rows << 16):
                    raise OSError('无法调整终端大小')

        def write(self, data):
            with self.lock:
                if not self.pc:
                    raise OSError('终端已关闭')
                os.write(self.writer, data)

        def kill(self):
            with self.lock:
                if self.pc:
                    terminate(self.proc.process, 1)

        def finish(self):
            wait(self.proc.process, 0xffffffff)
            code = D()
            status(self.proc.process, c.byref(code))
            with self.lock:
                pc, self.pc = self.pc, None
                os.close(self.writer)
                release(self.proc.process)
            close(pc)  # Output must continue draining until ClosePseudoConsole returns.
            return code.value
else:
    import fcntl
    import pty
    import signal
    import struct
    import termios

    class Terminal:
        def __init__(self, args, cwd, cols, rows):
            self.reader, slave = pty.openpty()
            try:
                self.change(cols, rows)
                self.proc = subprocess.Popen(args, cwd=cwd, stdin=slave, stdout=slave,
                    stderr=slave, start_new_session=True, env={**os.environ,'TERM':'xterm-256color'})
            except Exception:
                os.close(self.reader)
                raise
            finally:
                os.close(slave)

        def change(self, cols, rows):
            fcntl.ioctl(self.reader, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))

        def write(self, data):
            os.write(self.reader, data)

        def kill(self):
            if self.proc.poll() is None:
                os.killpg(self.proc.pid, signal.SIGKILL)

        def finish(self):
            return self.proc.wait()
