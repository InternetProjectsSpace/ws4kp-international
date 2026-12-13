#!/usr/bin/env python3
# Fullscreen, borderless, override-redirect "We'll be right back" slate for the Xvfb capture display (no window manager on :99).
# Override-redirect = no WM needed and nothing can resize/steal it; it re-raises itself every 100 ms so a freshly mapped Chromium
# window (which maps on top when there is no WM) can never cover it. Exits on SIGTERM/SIGINT or if the X connection dies.
import os, signal, sys, tkinter as tk
img = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "brb-720p.png")
r = tk.Tk()
r.overrideredirect(True)
r.geometry("1280x720+0+0")
r.configure(bg="black", cursor="none")
p = tk.PhotoImage(file=img)
tk.Label(r, image=p, borderwidth=0, highlightthickness=0, bg="black").pack()
def stop(*_): r.destroy()
signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
def raise_loop():
    try: r.lift(); r.attributes("-topmost", True)
    except tk.TclError: pass
    r.after(100, raise_loop)
def sigpoll(): r.after(200, sigpoll)   # lets Python run signal handlers while Tk is idle
raise_loop(); sigpoll()
r.mainloop()
