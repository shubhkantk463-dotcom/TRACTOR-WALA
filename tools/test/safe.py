#!/usr/bin/env python3
"""टेस्ट सुरक्षा — कोई टेस्ट लाइव बैकएंड को छू न सके।

समस्या: "PIN हटाओ" जैसे बटन सीधे Supabase REST को PATCH करते हैं —
ऐप का सिंक-इंजन बंद करने से भी वो जाते हैं। एक बार बटन-ऑडिट ने लाइव से
PIN मिटा दिया था।

अब हर टेस्ट में यह helper लगता है:
  strict=True  → लाइव सर्वर से कोई कॉल नहीं (सिर्फ़ ऐप का UI टेस्ट)
  strict=False → सिर्फ़ पढ़ने की कॉल जाएँ, लिखने वाली (PATCH/PUT/DELETE/
                  write-*) हमेशा रुक जाए
"""
BLOCKED_HOSTS = ('supabase.co', 'firebaseio.com', 'firebaseapp.com',
                 'mcode.io')

OFF_CFG = """try{localStorage.setItem('tw_sync_cfg_v2', JSON.stringify({supabase:{on:false},firebase:{on:false},auto:false,pollSec:9999,includeDemo:false}));}catch(e){}"""


def is_live(url):
    u = (url or '').lower()
    return any(h in u for h in BLOCKED_HOSTS)


def _is_write(request):
    if request.method in ('PATCH', 'PUT', 'DELETE'):
        return True
    if request.method == 'POST':
        u = (request.url or '').lower()
        if 'write-' in u or 'action=write' in u:
            return True
        try:
            body = (request.post_data or '').lower()
            if 'write-' in body:
                return True
        except Exception:
            pass
    return False


def harden(ctx, strict=True, log=None, keep_sync=False):
    """लाइव बैकएंड को रोक दो। हर टेस्ट में यह ज़रूर लगाओ।

    strict=True  → लाइव सर्वर से कोई कॉल नहीं (सिर्फ़ ऐप का UI टेस्ट)
    strict=False → सिर्फ़ पढ़ने की कॉल जाएँ, लिखने वाली (PATCH/PUT/DELETE/
                   write-*) हमेशा रुक जाए
    keep_sync=True → सिंक-इंजन चालू रहे (लाइव जाँच के लिए)
    """

    def handler(route, request):
        if is_live(request.url) and (strict or _is_write(request)):
            if log is not None:
                log.append('BLOCKED ' + request.method + ' ' + request.url[:120])
            try:
                route.abort()
            except Exception:
                pass
        else:
            try:
                route.continue_()
            except Exception:
                pass

    ctx.route('**/*', handler)
    if not keep_sync:
        try:
            ctx.add_init_script(OFF_CFG)
        except Exception:
            pass
    return ctx


def live_readonly(ctx, log=None):
    """लाइव जाँच — सिर्फ़ GET (पढ़ना) जाए, कोई लिखावट नहीं। सिंक चालू रहे।"""

    def handler(route, request):
        if is_live(request.url) and request.method != 'GET':
            if log is not None:
                log.append('BLOCKED ' + request.method + ' ' + request.url[:120])
            try:
                route.abort()
            except Exception:
                pass
        else:
            try:
                route.continue_()
            except Exception:
                pass

    ctx.route('**/*', handler)
    return ctx


async def harden_async(ctx, strict=True, log=None):
    """all.py (async playwright) के लिए वही।"""

    async def handler(route, request):
        if is_live(request.url) and (strict or _is_write(request)):
            if log is not None:
                log.append('BLOCKED ' + request.method + ' ' + request.url[:120])
            try:
                await route.abort()
            except Exception:
                pass
        else:
            try:
                await route.continue_()
            except Exception:
                pass

    await ctx.route('**/*', handler)
    try:
        await ctx.add_init_script(OFF_CFG)
    except Exception:
        pass
    return ctx
