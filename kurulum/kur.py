#!/usr/bin/env python3
"""Kurulum penceresi: install.sh ve kaldir.sh'yi düğmeyle çalıştırır. Yönetici izni yalnızca Görev Yöneticisi
(sistem izleyicisi) eksikse, onu yüklemek için istenir."""
import glob, locale, os, re, subprocess, threading, time

import gi
gi.require_version('Gtk', '4.0')
gi.require_version('Adw', '1')
from gi.repository import Adw, Gdk, Gio, GLib, Gtk

D = os.path.join(os.path.dirname(os.path.realpath(__file__)), '..')
UUID = 'windows11@tarik'
VERI = os.environ.get('XDG_DATA_HOME') or os.path.expanduser('~/.local/share')
KLASOR = os.path.join(VERI, 'gnome-shell/extensions', UUID)
try:
    locale.setlocale(locale.LC_ALL, '')
except locale.Error:      # seçili dilin paketi bilgisayarda yok
    pass
SIRA = ('tr', 'en', 'de', 'nl', 'fr', 'es', 'pt')
DILLER = (('en', 'English'), ('tr', 'Türkçe'), ('de', 'Deutsch'), ('nl', 'Nederlands'), ('fr', 'Français'), ('es', 'Español'), ('pt', 'Português'))
AYAR = os.path.join(os.environ.get('XDG_CONFIG_HOME') or os.path.expanduser('~/.config'), 'win11/dil')      # eklenti de burayı okur
with open(os.path.join(D, 'kurulum/dil.txt'), encoding='utf-8') as f:
    SOZLUK = {p[0]: p for p in (x.rstrip('\n').split('|') for x in f if x[0] != '#') if len(p) == len(SIRA)}


def ilk_dil():
    """daha önce seçilen dil, yoksa bilgisayarınki, o da bizde yoksa İngilizce"""
    try:
        k = open(AYAR).read().strip()
    except OSError:
        k = ''
    ortam = (os.environ.get('LANGUAGE') or os.environ.get('LC_ALL') or os.environ.get('LC_MESSAGES') or os.environ.get('LANG') or '')
    return next((x for x in [k] + [o[:2] for o in ortam.split(':')] if x in SIRA), 'en')


dil = ilk_dil()

CSS = '''
window.w11 { background: #eef4fc; color: #1b1b1b; }
.w11 .baslik { font-size: 27px; font-weight: 600; }
.w11 .metin { font-size: 15px; }
.w11 .soluk { font-size: 13px; color: #5c6370; }
.w11 .uyari { background: #fff4ce; border-radius: 6px; padding: 10px 14px; }
.w11 .hata { background: #fde7e9; border-radius: 6px; padding: 10px 14px; }
.w11 button.dugme { min-height: 34px; min-width: 120px; padding: 0 18px; border-radius: 5px; font-weight: 400;
  background: #fdfdfd; color: #1b1b1b; border: 1px solid #d3d8e0; box-shadow: none; }
.w11 button.dugme:hover { background: #f3f6fa; }
.w11 button.mavi { background: #0067c0; color: white; border-color: #0067c0; }
.w11 button.mavi:hover { background: #1975c5; }
.w11 button:focus-visible { outline: 2px solid #1b1b1b; outline-offset: 2px; }
.w11 progressbar trough { min-height: 5px; border-radius: 3px; background: #cfd9e8; }
.w11 progressbar progress { min-height: 5px; border-radius: 3px; background: #0067c0; }
.w11 .liste > button { min-height: 34px; border-radius: 5px; background: #fdfdfd; color: #1b1b1b; border: 1px solid #d3d8e0; box-shadow: none; }
.w11 .resim { border-radius: 10px; }
.w11 windowcontrols button { color: #1b1b1b; }
@media (prefers-color-scheme: dark) {
  window.w11 { background: #101a2e; color: #f3f3f3; }
  .w11 .soluk { color: #a9b3c4; }
  .w11 .uyari { background: #433519; }
  .w11 .hata { background: #442726; }
  .w11 .liste > button { background: #24304a; color: #f3f3f3; border-color: #35435f; }
  .w11 button.dugme { background: #24304a; color: #f3f3f3; border-color: #35435f; }
  .w11 button.dugme:hover { background: #2c3a57; }
  .w11 button.mavi { background: #4cc2ff; color: #00131f; border-color: #4cc2ff; }
  .w11 button.mavi:hover { background: #47b1e8; }
  .w11 button:focus-visible { outline-color: #f3f3f3; }
  .w11 progressbar trough { background: #2b3957; }
  .w11 progressbar progress { background: #4cc2ff; }
  .w11 windowcontrols button { color: #f3f3f3; }
}
'''


def _(tr):
    return SOZLUK[tr][SIRA.index(dil)] if tr in SOZLUK else tr


def cikti(*k):
    try:
        return subprocess.run(k, capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ''


# denenmiş GNOME sürümleri: aynı paket hepsinde çalışır, sürüm farklarını eklenti kendi halleder
SURUMLER = (46, 47, 48, 49, 50, 51)


def gnome():
    m = re.search(r'\d+', cikti('gnome-shell', '--version'))
    return int(m[0]) if m else 0


def acildi():
    """Kurulan sürüm çalışmaya başladı mı: çekirdek açılınca kendi damgasıyla bir biçim dosyası yazar.
    İlk kurulumda masaüstü eklentiyi henüz tanımaz, bir kez oturum kapatmak gerekir."""
    onbellek = os.environ.get('XDG_CACHE_HOME') or os.path.expanduser('~/.cache')
    try:
        damga = open(os.path.join(KLASOR, 'live/SURUM')).read().strip()
    except OSError:
        return False
    for _i in range(12):
        if glob.glob(os.path.join(glob.escape(onbellek), 'win11', f'tema-{damga}*.css')):
            return True
        time.sleep(0.25)
    return False


def yonetici_var():
    return subprocess.run(['bash', os.path.join(D, 'install.sh'), '--yonetici-var'], stdin=subprocess.DEVNULL).returncode == 0


def tema_acik():
    return "'premium@tarik'" in cikti('gsettings', 'get', 'org.gnome.shell', 'enabled-extensions')


class Pencere(Adw.ApplicationWindow):
    def __init__(self, app):
        super().__init__(application=app, title=_('Windows 11 Kurulumu'),
                         default_width=860, default_height=500, resizable=False)
        self.add_css_class('w11')
        ust = Gtk.HeaderBar(show_title_buttons=True, title_widget=Gtk.Label())
        ust.add_css_class('flat')
        resim = Gtk.Picture.new_for_filename(os.path.join(D, 'core/arka/win-masaustu-3b.jpg'))
        resim.set_content_fit(Gtk.ContentFit.COVER)
        resim.set_can_shrink(True)
        resim.set_overflow(Gtk.Overflow.HIDDEN)
        resim.add_css_class('resim')
        sol = Adw.Clamp(maximum_size=330, tightening_threshold=330, child=resim)
        sol.set_size_request(330, -1)
        self.alan = Adw.Bin(hexpand=True, vexpand=True)
        kutu = Gtk.Box(spacing=36, margin_start=32, margin_end=40, margin_bottom=32, vexpand=True)
        kutu.append(sol)
        kutu.append(self.alan)
        dis = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        dis.append(ust)
        dis.append(kutu)
        self.set_content(dis)
        self.mesgul = False
        self.connect('close-request', lambda *_a: self.mesgul)      # kopyalama yarıda kalmasın
        self.dil_sec()

    def sayfa(self, baslik, *orta, dugmeler=()):
        """dugmeler: (yazı, işlev, mavi mi)"""
        k = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=16)
        k.append(self.yazi(baslik, 'baslik'))
        for x in orta:
            k.append(x)
        k.append(Gtk.Box(vexpand=True))
        alt = Gtk.Box(spacing=10, halign=Gtk.Align.END)
        for yazi, fn, mavi in dugmeler:
            b = Gtk.Button(label=yazi)
            b.add_css_class('dugme')
            b.connect('clicked', lambda _b, f=fn: f())
            alt.append(b)
            if mavi:
                b.add_css_class('mavi')
                son = b
        k.append(alt)
        self.alan.set_child(k)
        if any(d[2] for d in dugmeler):
            son.grab_focus()

    def yazi(self, s, *siniflar):
        y = Gtk.Label(label=s, wrap=True, xalign=0, width_chars=1, max_width_chars=52)
        for c in siniflar or ('metin',):
            y.add_css_class(c)
        return y

    def dil_sec(self):
        """ilk sayfa: Windows kurulumundaki gibi önce dil"""
        def degisti(l, _p):
            global dil
            dil = DILLER[l.props.selected][0]
            GLib.idle_add(self.dil_sec)
        liste = Gtk.DropDown.new_from_strings([ad for _k, ad in DILLER])
        liste.props.selected = [k for k, _ad in DILLER].index(dil)
        liste.set_halign(Gtk.Align.START)
        liste.set_size_request(240, -1)
        liste.add_css_class('liste')
        liste.connect('notify::selected', degisti)
        self.set_title(_('Windows 11 Kurulumu'))
        self.sayfa(_('Dilini seç'), liste, self.yazi(_('Görev çubuğu, menüler ve masaüstü bu dilde olur.')),
                   self.yazi(_('Sonradan değiştirmek için görev çubuğunun boş yerine sağ tıkla.'), 'soluk'),
                   dugmeler=[(_('Kapat'), self.close, False), (_('İleri'), self.ilk, True)])
        return GLib.SOURCE_REMOVE

    def ilk(self):
        kapat = (_('Kapat'), self.close, False)
        surum = gnome()
        if surum not in SURUMLER:
            yazi = (_('Bu görünüm GNOME {0} ile {1} arasındaki sürümlerde çalışır. Bu bilgisayarda GNOME {2} var.') if surum else
                    _('Bu görünüm GNOME {0} ile {1} arasındaki sürümlerde çalışır. Bu bilgisayarda GNOME bulunamadı.'))
            return self.sayfa(_('Bu bilgisayara kurulamıyor'), self.yazi(yazi.format(SURUMLER[0], SURUMLER[-1], surum)),
                              dugmeler=[(kapat[0], kapat[1], True)])
        if os.path.exists(os.path.join(KLASOR, 'live/SURUM')):
            return self.sayfa(_('Windows 11 yüklü'),
                              self.yazi(_('Bu sürüme güncelleyebilir ya da kaldırıp eski masaüstüne dönebilirsin.')),
                              *([] if yonetici_var() else [self.yazi(_('Bu bilgisayarda Görev Yöneticisi yok, o da yüklenecek. Bunun için parolan sorulur.'), 'uyari')]),
                              dugmeler=[(_('Kaldır'), self.kaldir, False), (_('Güncelle'), self.kur, True)])
        orta = [self.yazi(_('Görev çubuğu, Başlat menüsü, masaüstü ve uygulamalar Windows 11 gibi görünecek.')),
                self.yazi(_('Dosyalarına dokunulmaz. İstediğin zaman bu pencereden kaldırabilirsin, eski ayarların geri gelir.'))]
        if tema_acik():
            orta.append(self.yazi(_('Tema eklentin kapatılacak, ikisi birlikte çalışamaz.'), 'uyari'))
        if not yonetici_var():
            orta.append(self.yazi(_('Bu bilgisayarda Görev Yöneticisi yok, o da yüklenecek. Bunun için parolan sorulur.'), 'uyari'))
        orta.append(self.yazi(_('Resmi olmayan bir projedir, Microsoft ile bağı yoktur.'), 'soluk'))
        self.sayfa(_("Windows 11'i yükle"), *orta,
                   dugmeler=[(_('Geri'), self.dil_sec, False), (_('Şimdi kur'), self.kur, True)])

    def calistir(self, betik, baslik, bitti):
        self.mesgul = True
        cubuk = Gtk.ProgressBar()
        durum = self.yazi(_('Hazırlanıyor'), 'soluk')
        self.sayfa(baslik, cubuk, durum)
        adim = [0.05]
        cubuk.set_fraction(0.05)

        def satir(s):
            adim[0] = min(0.95, adim[0] + 0.24)
            cubuk.set_fraction(adim[0])
            durum.set_label(_(s))

        def is_():
            son, self.eksik = [], []
            try:
                p = subprocess.Popen(['bash', os.path.join(D, betik)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     stdin=subprocess.DEVNULL, text=True, cwd='/', env={**os.environ, 'WIN11_DIL': dil})
                for s in p.stdout:
                    if s.startswith('» '):
                        GLib.idle_add(satir, s[2:].strip())
                    elif s.startswith('! '):
                        self.eksik.append(s[2:].strip())
                    elif s.strip():
                        son = son[-5:] + [s.strip()]        # hatanın nedeni çoğu zaman son satırda değil
                kod = p.wait()
                self.canli = not kod and betik == 'install.sh' and acildi()
            except OSError as e:
                kod, son = 1, [str(e)]
            GLib.idle_add(son_, kod, son)

        def son_(kod, son):
            self.mesgul = False
            if kod:
                self.sayfa(_('Tamamlanamadı'), self.yazi('\n'.join(_(s) for s in son), 'metin', 'hata'),
                           dugmeler=[(_('Kapat'), self.close, False), (_('Yeniden dene'), self.ilk, True)])
            else:
                bitti()
        threading.Thread(target=is_, daemon=True).start()

    def kur(self):
        self.calistir('install.sh', _('Windows 11 kuruluyor'), self.kuruldu)

    def kuruldu(self):
        eksik = [self.yazi(_(e), 'uyari') for e in self.eksik]
        if self.canli:
            return self.sayfa(_('Windows 11 hazır'),
                              self.yazi(_('Masaüstün şimdi Windows 11.')), *eksik,
                              dugmeler=[(_('Kapat'), self.close, True)])
        self.sayfa(_('Son bir adım kaldı'),
                   self.yazi(_('Oturumu kapatıp yeniden aç, Windows 11 kendiliğinden gelir. Önce açık işlerini kaydet.')), *eksik,
                   dugmeler=[(_('Sonra'), self.close, False), (_('Oturumu kapat'), self.oturum, True)])

    def oturum(self):
        # düğme zaten sordu, GNOME bir daha sormasın; kaydedilmemiş işi olan uygulama varsa yine uyarır
        Gio.Subprocess.new(['gnome-session-quit', '--logout', '--no-prompt'], Gio.SubprocessFlags.NONE)
        self.close()

    def kaldir(self):
        self.calistir('kaldir.sh', _('Windows 11 kaldırılıyor'), lambda: self.sayfa(
            _('Windows 11 kaldırıldı'),
            self.yazi(_('Eski masaüstün geri geldi.')),
            dugmeler=[(_('Kapat'), self.close, True)]))


class Uygulama(Adw.Application):
    def __init__(self):
        super().__init__(application_id='dev.windows11gnome.Kurulum')

    def do_activate(self):
        if self.props.active_window:
            return self.props.active_window.present()
        c = Gtk.CssProvider()
        Gtk.StyleContext.add_provider_for_display(Gdk.Display.get_default(), c, 900)
        self._tema(c)
        Pencere(self).present()

    def _tema(self, c):
        def esitle(*_a):
            # @media'yı GTK 4.20'den eskisi tanımıyor: koyu bölüm gerekince ayrı eklenir
            acik, koyu = CSS.split('@media (prefers-color-scheme: dark) {')
            c.load_from_string(acik + (koyu.rstrip()[:-1] if Adw.StyleManager.get_default().get_dark() else ''))
        Adw.StyleManager.get_default().connect('notify::dark', esitle)
        esitle()


Uygulama().run()
