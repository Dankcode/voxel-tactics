import sys,json,base64,time
from playwright.sync_api import sync_playwright
import cv2, numpy as np
def dec(u): return cv2.imdecode(np.frombuffer(base64.b64decode(u.split(',')[1]),np.uint8),1)
class S:
    def __init__(s):
        s.p=sync_playwright().start(); s.b=s.p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']); s.g=s.b.new_page(viewport={'width':800,'height':600})
        s.g.on('pageerror',lambda e:print('ERR',e)); s.g.goto('http://localhost:5199/sheet.html'); s.g.wait_for_function('window.ready',timeout=120000)
    def load(s,**k): return s.g.evaluate('o=>load(o)',k)
    def shot(s,**k): return dec(s.g.evaluate('o=>shot(o)',k))
    def close(s): s.b.close(); s.p.stop()
def grid(a,g=8):
    h,w=a[0].shape[:2]; o=np.zeros((h*2+g,w*2+g,3),np.uint8)
    for i,m in enumerate(a): y=(i//2)*(h+g); x=(i%2)*(w+g); o[y:y+h,x:x+w]=m
    return o
