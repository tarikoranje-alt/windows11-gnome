#!/usr/bin/env python3
"""Kurulum penceresi: install.sh ve kaldir.sh'yi düğmeyle çalıştırır. Yönetici izni istemez."""
import glob, locale, os, re, subprocess, threading, time

import gi
gi.require_version('Gtk', '4.0')
gi.require_version('Adw', '1')
from gi.repository import Adw, Gdk, Gio, GLib, Gtk

D = os.path.join(os.path.dirname(os.path.realpath(__file__)), '..')
UUID = 'windows11@tarik'
VERI = os.environ.get('XDG_DATA_HOME') or os.path.expanduser('~/.local/share')
KLASOR = os.path.join(VERI, 'gnome-shell/extensions', UUID)
locale.setlocale(locale.LC_ALL, '') if os.environ.get('LANG') else None
TR = (os.environ.get('LANGUAGE') or os.environ.get('LC_ALL') or os.environ.get('LANG') or '').startswith('tr')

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
.w11 .resim { border-radius: 10px; }
.w11 windowcontrols button { color: #1b1b1b; }
@media (prefers-color-scheme: dark) {
  window.w11 { background: #101a2e; color: #f3f3f3; }
  .w11 .soluk { color: #a9b3c4; }
  .w11 .uyari { background: #433519; }
  .w11 .hata { background: #442726; }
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


def _(tr, en):
    return tr if TR else en


def cikti(*k):
    try:
        return subprocess.run(k, capture_output=True, text=True, timeout=10).stdout
    except (OSError, subprocess.TimeoutExpired):
        return ''


# denenmiş GNOME sürümleri: aynı paket hepsinde çalışır, sürüm farklarını eklenti kendi halleder
SURUMLER = (48, 49, 50, 51)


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


def tema_acik():
    return "'premium@tarik'" in cikti('gsettings', 'get', 'org.gnome.shell', 'enabled-extensions')


class Pencere(Adw.ApplicationWindow):
    def __init__(self, app):
        super().__init__(application=app, title=_('Windows 11 Kurulumu', 'Windows 11 Setup'),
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
        self.ilk()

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

    def ilk(self):
        kapat = (_('Kapat', 'Close'), self.close, False)
        surum = gnome()
        if surum not in SURUMLER:
            return self.sayfa(_('Bu bilgisayara kurulamıyor', "Can't be installed on this computer"),
                              self.yazi(_(f'Bu görünüm GNOME {SURUMLER[0]} ile {SURUMLER[-1]} arasındaki sürümlerde çalışır. Bu bilgisayarda {f"GNOME {surum}" if surum else "GNOME"} {"var" if surum else "bulunamadı"}.',
                                          f'This look works on GNOME {SURUMLER[0]} to {SURUMLER[-1]}. This computer has {f"GNOME {surum}" if surum else "no GNOME"}.')),
                              dugmeler=[(kapat[0], kapat[1], True)])
        if os.path.exists(os.path.join(KLASOR, 'live/SURUM')):
            return self.sayfa(_('Windows 11 yüklü', 'Windows 11 is installed'),
                              self.yazi(_('Bu sürüme güncelleyebilir ya da kaldırıp eski masaüstüne dönebilirsin.',
                                          'You can update to this version, or remove it and get your old desktop back.')),
                              dugmeler=[(_('Kaldır', 'Remove'), self.kaldir, False), (_('Güncelle', 'Update'), self.kur, True)])
        orta = [self.yazi(_('Görev çubuğu, Başlat menüsü, masaüstü ve uygulamalar Windows 11 gibi görünecek.',
                            'The taskbar, Start menu, desktop and apps will look like Windows 11.')),
                self.yazi(_('Dosyalarına dokunulmaz. İstediğin zaman bu pencereden kaldırabilirsin, eski ayarların geri gelir.',
                            'Your files are not touched. You can remove it from this window at any time and get your old settings back.'))]
        if tema_acik():
            orta.append(self.yazi(_('Tema eklentin kapatılacak, ikisi birlikte çalışamaz.',
                                    'Your Tema extension will be turned off, the two cannot run together.'), 'uyari'))
        orta.append(self.yazi(_('Resmi olmayan bir projedir, Microsoft ile bağı yoktur.',
                                'Unofficial project, not affiliated with Microsoft.'), 'soluk'))
        self.sayfa(_("Windows 11'i yükle", 'Install Windows 11'), *orta,
                   dugmeler=[(_('Vazgeç', 'Cancel'), self.close, False), (_('Şimdi kur', 'Install now'), self.kur, True)])

    def calistir(self, betik, baslik, bitti):
        self.mesgul = True
        cubuk = Gtk.ProgressBar()
        durum = self.yazi(_('Hazırlanıyor', 'Getting ready'), 'soluk')
        self.sayfa(baslik, cubuk, durum)
        adim = [0.05]
        cubuk.set_fraction(0.05)

        def satir(s):
            adim[0] = min(0.95, adim[0] + 0.3)
            cubuk.set_fraction(adim[0])
            if TR:
                durum.set_label(s)

        def is_():
            son = ''
            try:
                p = subprocess.Popen(['bash', os.path.join(D, betik)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     stdin=subprocess.DEVNULL, text=True, cwd='/')
                for s in p.stdout:
                    if s.startswith('» '):
                        GLib.idle_add(satir, s[2:].strip())
                    elif s.strip():
                        son = s.strip()
                kod = p.wait()
                self.canli = not kod and betik == 'install.sh' and acildi()
            except OSError as e:
                kod, son = 1, str(e)
            GLib.idle_add(son_, kod, son)

        def son_(kod, son):
            self.mesgul = False
            if kod:
                self.sayfa(_('Tamamlanamadı', "That didn't work"), self.yazi(son, 'metin', 'hata'),
                           dugmeler=[(_('Kapat', 'Close'), self.close, False), (_('Yeniden dene', 'Try again'), self.ilk, True)])
            else:
                bitti()
        threading.Thread(target=is_, daemon=True).start()

    def kur(self):
        self.calistir('install.sh', _('Windows 11 kuruluyor', 'Installing Windows 11'), self.kuruldu)

    def kuruldu(self):
        if self.canli:
            return self.sayfa(_('Windows 11 hazır', 'Windows 11 is ready'),
                              self.yazi(_('Masaüstün şimdi Windows 11.', 'Your desktop is now Windows 11.')),
                              dugmeler=[(_('Kapat', 'Close'), self.close, True)])
        self.sayfa(_('Son bir adım kaldı', 'One last step'),
                   self.yazi(_('Oturumu kapatıp yeniden aç, Windows 11 kendiliğinden gelir. Önce açık işlerini kaydet.',
                               'Log out and back in, and Windows 11 appears by itself. Save your open work first.')),
                   dugmeler=[(_('Sonra', 'Later'), self.close, False), (_('Oturumu kapat', 'Log out'), self.oturum, True)])

    def oturum(self):
        # düğme zaten sordu, GNOME bir daha sormasın; kaydedilmemiş işi olan uygulama varsa yine uyarır
        Gio.Subprocess.new(['gnome-session-quit', '--logout', '--no-prompt'], Gio.SubprocessFlags.NONE)
        self.close()

    def kaldir(self):
        self.calistir('kaldir.sh', _('Windows 11 kaldırılıyor', 'Removing Windows 11'), lambda: self.sayfa(
            _('Windows 11 kaldırıldı', 'Windows 11 was removed'),
            self.yazi(_('Eski masaüstün geri geldi.', 'Your old desktop is back.')),
            dugmeler=[(_('Kapat', 'Close'), self.close, True)]))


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
