#!/usr/bin/env python3
"""Sesle yazma (Super+H) ve canlı altyazı (Super+Ctrl+L) için ses tanıma. Ses bilgisayardan çıkmaz.

    python3 -I ses.py KLASÖR var DİL        paket kurulu mu: {"var": true}
    python3 -I ses.py KLASÖR indir DİL      Vosk kitaplığını ve dilin küçük modelini indirir
    python3 -I ses.py KLASÖR dinle DİL      mikrofon      → {"ara": "…"}, {"yazi": "…"}
    python3 -I ses.py KLASÖR altyazi DİL    hoparlörden çıkan ses
    … | python3 -I ses.py KLASÖR akis DİL   16 kHz, tek kanal, s16 (deneme için)

Her satır bir JSON. İnen dosyaların özeti (sha256) aşağıdakiyle aynı değilse kurulmaz.
Vosk ve modeller: Alpha Cephei, Apache 2.0.
"""
import ctypes, hashlib, json, os, platform, shutil, signal, subprocess, sys, tempfile, urllib.request, zipfile

PYPI = 'https://files.pythonhosted.org/packages/'
KITAPLIK = {
    'aarch64': (PYPI + 'a4/23/3130a69fa0bf4f5566a52e415c18cd854bf561547bb6505666a6eb1bb625/vosk-0.3.45-py3-none-manylinux2014_aarch64.whl',
                '54efb47dd890e544e9e20f0316413acec7f8680d04ec095c6140ab4e70262704'),
    'x86_64': (PYPI + 'fc/ca/83398cfcd557360a3d7b2d732aee1c5f6999f68618d1645f38d53e14c9ff/vosk-0.3.45-py3-none-manylinux_2_12_x86_64.manylinux2010_x86_64.whl',
               '25e025093c4399d7278f543568ed8cc5460ac3a4bf48c23673ace1e25d26619f'),
}
MODEL = {
    'tr': ('tr-0.3', '8c8d07cec1bce31add14967c16891c84152cdf76d391e33c08278119b9ea96e5'),
    'en': ('en-us-0.15', '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498'),
    'de': ('de-0.15', 'b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43'),
    'nl': ('nl-0.22', '039811c3b829de64e4f123a9f684a53784005b212a346ac0b899dc7efce2ed0a'),
    'fr': ('fr-0.22', 'cabf6180e177eb9b3a9a9d43a437bd5e549f3a7d09525e5d69a3fed787be12ad'),
    'es': ('es-0.42', '09b239888f633ef2f0b4e09736e3d9936acfd810bc65d53fad45261762c6511f'),
    'pt': ('pt-0.3', '6e1ce909032e1afa7a88e68a3d628ecafff302bdf195befab308826c395e93b7'),
}
HIZ = 16000


def yaz(**k):
    print(json.dumps(k, ensure_ascii=False), flush=True)


def yollar(kok, dil):
    return os.path.join(kok, 'libvosk-0.3.45.so'), os.path.join(kok, f'vosk-model-small-{MODEL[dil][0]}')


def indir(url, ozet, hedef, bas, son):
    """dosyayı indirir, özetini denetler; ilerlemeyi bas–son arasında bildirir"""
    h, n = hashlib.sha256(), 0
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'python'}), timeout=30) as r, open(hedef, 'wb') as f:
        boy = int(r.headers.get('Content-Length') or 0)
        while p := r.read(1 << 18):
            f.write(p)
            h.update(p)
            n += len(p)
            yaz(indir=round(bas + (son - bas) * (n / boy if boy else 0), 3))
    if h.hexdigest() != ozet:
        raise ValueError('sha256')


def kur(kok, dil):
    so, model = yollar(kok, dil)
    os.makedirs(kok, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=kok) as t:
        z = os.path.join(t, 'inen.zip')
        if not os.path.exists(so):
            url, ozet = KITAPLIK[platform.machine()]
            indir(url, ozet, z, 0, 0.1)
            with zipfile.ZipFile(z) as a:
                shutil.move(a.extract('vosk/libvosk.so', t), so)
        if not os.path.isdir(model):
            ad, ozet = MODEL[dil]
            indir(f'https://alphacephei.com/vosk/models/vosk-model-small-{ad}.zip', ozet, z, 0.1, 0.97)
            with zipfile.ZipFile(z) as a:
                a.extractall(os.path.join(t, 'm'))
            shutil.move(os.path.join(t, 'm', os.path.basename(model)), model)
    yaz(indir=1)


def kaydedici(kaynak):
    hoparlor = kaynak == 'altyazi'
    if shutil.which('pw-record'):
        return ['pw-record', '--raw', '--rate', str(HIZ), '--channels', '1', '--format', 's16', '--latency', '100ms',
                *(['-P', '{ stream.capture.sink = true }'] if hoparlor else []), '-']
    if shutil.which('parec'):
        return ['parec', '--raw', f'--rate={HIZ}', '--channels=1', '--format=s16le', '--latency-msec=100',
                '-d', '@DEFAULT_MONITOR@' if hoparlor else '@DEFAULT_SOURCE@']
    return None


def dinle(kok, dil, kaynak):
    so, model = yollar(kok, dil)
    v = ctypes.CDLL(so)
    v.vosk_model_new.restype = v.vosk_recognizer_new.restype = ctypes.c_void_p
    v.vosk_model_new.argtypes = [ctypes.c_char_p]
    v.vosk_recognizer_new.argtypes = [ctypes.c_void_p, ctypes.c_float]
    v.vosk_recognizer_accept_waveform.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
    for f in (v.vosk_recognizer_result, v.vosk_recognizer_partial_result, v.vosk_recognizer_final_result):
        f.argtypes, f.restype = [ctypes.c_void_p], ctypes.c_char_p
    v.vosk_set_log_level(-1)
    m = v.vosk_model_new(os.fsencode(model))
    r = m and v.vosk_recognizer_new(m, float(HIZ))
    if not r:
        yaz(hata='model')
        return
    p = None
    if kaynak == 'akis':
        giris = sys.stdin.buffer
    else:
        k = kaydedici(kaynak)
        if not k:
            yaz(hata='kaydedici')
            return
        p = subprocess.Popen(k, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                             preexec_fn=lambda: ctypes.CDLL(None).prctl(1, 15))
        giris = p.stdout
    yaz(hazir=True)
    son = ''
    try:
        while b := giris.read(HIZ // 5 * 2):       # 0,2 saniyelik parçalar
            if v.vosk_recognizer_accept_waveform(r, b, len(b)):
                y, son = json.loads(v.vosk_recognizer_result(r))['text'], ''
                if y:
                    yaz(yazi=y)
            else:
                a = json.loads(v.vosk_recognizer_partial_result(r))['partial']
                if a != son:
                    son = a
                    yaz(ara=a)
        y = json.loads(v.vosk_recognizer_final_result(r))['text']
        if y:
            yaz(yazi=y)
        if p and p.wait():
            yaz(hata='ses')
    finally:
        if p:
            p.kill()


def main():
    kok, is_, dil = sys.argv[1:4]
    # eklenti kapanırsa ya da çökerse mikrofon açık kalmasın
    ctypes.CDLL(None).prctl(1, 15)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    try:
        if is_ == 'var':
            yaz(var=all(map(os.path.exists, yollar(kok, dil))), islemci=platform.machine() in KITAPLIK)
        elif is_ == 'indir':
            kur(kok, dil)
        else:
            dinle(kok, dil, is_)
    except BrokenPipeError:
        pass
    except Exception as e:
        yaz(hata=type(e).__name__, ayrinti=str(e)[:200])


main()
