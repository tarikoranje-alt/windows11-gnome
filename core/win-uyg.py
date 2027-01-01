#!/usr/bin/env python3
"""Sistem uygulamalarının düzenini Windows 11'e benzetir (dosyalarına dokunmadan).

Yüklü uygulamanın içindeki arayüz (.ui) dosyası okunur, değiştirilmiş kopyası KLASÖR'e yazılır.
Uygulama açılırken G_RESOURCE_OVERLAYS sayesinde kendi dosyası yerine bu kopyayı kullanır.
Yalnızca denenmiş dosyalar değiştirilir: asıl dosyanın özeti win-uyg.json'dakinden farklıysa
(uygulama güncellenmiş) o dosyaya dokunulmaz, uygulama kendi düzeniyle açılır.
Çıktı: değişkenin değeri (hiçbiri olmadıysa boş).

    python3 -I win-uyg.py KLASÖR [gerçek ad] [resim] [tr]
    python3 -I win-uyg.py --kaydet     yüklü sürümlerin özetini "denendi" diye yazar
"""
import ctypes, hashlib, json, os, shutil, sys, tempfile
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape
from gi.repository import Gio, GLib

HEDEF, KISI, RESIM, DIL = (sys.argv[1:] + ['', '', ''])[:4]
TR = DIL.startswith('tr')
YOL = os.path.dirname(os.path.abspath(__file__))
OZET = os.path.join(YOL, 'win-uyg.json')
SIRA = ('tr', 'en', 'de', 'nl', 'fr', 'es', 'pt')
SOZLUK = {}
if DIL[:2] in SIRA[2:]:
    with open(os.path.join(YOL, 'dil.txt'), encoding='utf-8') as f:
        for s in f:
            p = s.rstrip('\n').split('|')
            if len(p) == len(SIRA) and s[0] != '#':
                SOZLUK[p[0]] = p[SIRA.index(DIL[:2])]
D = lambda tr, en: tr if TR else SOZLUK.get(tr, en)
# XML metninin içine konan yazı (ET ile yazılanlar kendiliğinden kaçışlanır, onlarda D yeter)
DX = lambda tr, en: escape(D(tr, en), {'"': '&quot;', "'": '&apos;'})


def surum(kitaplik, islev):
    try:
        return getattr(ctypes.CDLL(kitaplik), islev)()
    except (OSError, AttributeError):
        return 0


# Fedora, Arch, Debian/Ubuntu
LIBADW = next((y for y in (f'/usr/lib{e}/libadwaita-1.so.0' for e in ('64', '', f'/{os.uname().machine}-linux-gnu')) if os.path.exists(y)), '')
GTK = surum('libgtk-4.so.1', 'gtk_get_minor_version')
ADW = surum('libadwaita-1.so.0', 'adw_get_minor_version')


def kaynaklar(yol):
    """ELF dosyasına gömülü GResource'lar"""
    with open(yol, 'rb') as f:
        d = f.read()
    butun, i, son = GLib.Bytes.new(d), 0, []
    while (i := d.find(b'GVariant', i)) >= 0:
        try:
            son.append(Gio.Resource.new_from_data(GLib.Bytes.new_from_bytes(butun, i, len(d) - i)))
        except GLib.Error:
            pass
        i += 8
    return son


def dosyalar(res):
    def gez(p):
        for c in res.enumerate_children(p, 0):
            if c.endswith('/'):
                yield from gez(p + c)
            else:
                yield p + c
    try:
        yield from gez('/')
    except GLib.Error:
        return


# ---------------------------------------------------------------- XML yardımcıları
class Olmadi(Exception):
    pass


def X(s):
    return ET.fromstring(s)


def nesne(kok, sinif=None, id=None):
    for e in kok.iter():
        if e.tag in ('object', 'template') and (sinif is None or e.get('class') == sinif) and (id is None or e.get('id') == id):
            return e
    raise Olmadi(f'{sinif or ""}#{id or ""} yok')


def varmi(kok, id):
    return any(e.get('id') == id for e in kok.iter('object'))


def ust(kok, e):
    for u in kok.iter():
        if e in list(u):
            return u
    raise Olmadi('üst yok')


def ozellik(e, ad, deger):
    for p in e.findall('property'):
        if p.get('name') == ad:
            e.remove(p)
    p = ET.Element('property', name=ad)
    p.text = deger
    e.insert(0, p)


def sinif(e, *adlar):
    st = e.find('style')
    if st is None:
        st = ET.SubElement(e, 'style')
    for a in adlar:
        ET.SubElement(st, 'class', name=a)


def cocuk(e, tur=None):
    k = ET.Element('child', **({'type': tur} if tur else {}))
    k.append(e)
    return k


def cikar(kok, e):
    """nesneyi saran <child>/<property> ile birlikte çıkar, nesneyi döndür"""
    sar = ust(kok, e)
    ust(kok, sar).remove(sar)
    return e


def pencere(kok):
    for e in kok:
        if e.tag == 'template' or e.tag == 'object' and 'Window' in e.get('class', ''):
            return e
    raise Olmadi('pencere yok')


ETIKET = '<object class="GtkLabel"><property name="label">{}</property><property name="xalign">0</property><style>{}</style></object>'


# ---------------------------------------------------------------- Ayarlar
def ayar_pencere(k):
    p = pencere(k)
    sinif(p, 'win-ayarlar')
    ozellik(p, 'default-width', '1120')
    ozellik(p, 'default-height', '740')
    sv = nesne(k, id='split_view')
    for a, v in (('min-sidebar-width', '270'), ('max-sidebar-width', '320'), ('sidebar-width-fraction', '0.29')):
        ozellik(sv, a, v)
    dugme = nesne(k, id='search_button')
    ozellik(dugme, 'visible', 'false')
    bar, giris = nesne(k, id='search_bar'), nesne(k, id='search_entry')
    baslik = nesne(k, 'AdwHeaderBar')
    ozellik(baslik, 'show-title', 'false')
    baslik.append(cocuk(X(ETIKET.format(DX('Ayarlar', 'Settings'), '<class name="win-pencere-adi"/>')), 'start'))
    # arama kutusu hep görünür; yazı yazılınca arama sonuçlarına geçilir
    cikar(k, giris)
    for x in giris.findall('property'):
        if x.get('name') == 'placeholder-text' and (TR or SOZLUK):
            x.text = D('Bir ayar bulun', 'Find a setting')
            x.attrib.pop('translatable', None)
    if GTK >= 22:  # daha eski GTK'da bu özellik yok, pencere boş açılıyor
        ozellik(giris, 'key-capture-widget', p.get('class'))
    for x in bar.findall('property'):
        if x.get('name') == 'search-mode-enabled':
            bar.remove(x)
    bar.insert(0, ET.Element('property', {'name': 'search-mode-enabled', 'bind-source': 'search_entry',
                                          'bind-property': 'cursor-position', 'bind-flags': 'sync-create'}))
    ozellik(bar, 'visible', 'false')
    kutu = X('<object class="GtkBox"><property name="orientation">vertical</property><style><class name="win-ayar-ust"/></style></object>')
    if KISI:
        kart = X('''<object class="GtkBox"><property name="spacing">12</property><style><class name="win-profil"/></style>
          <child><object class="AdwAvatar"><property name="size">56</property><property name="show-initials">true</property></object></child>
          <child><object class="GtkBox"><property name="orientation">vertical</property><property name="valign">center</property>
            <child><object class="GtkLabel"><property name="xalign">0</property><property name="ellipsize">3</property><style><class name="win-profil-ad"/></style></object></child>
            <child><object class="GtkLabel"><property name="xalign">0</property><style><class name="win-profil-alt"/></style></object></child>
          </object></child></object>''')
        ozellik(nesne(kart, 'AdwAvatar'), 'text', KISI)
        if RESIM:
            ozellik(nesne(kart, 'AdwAvatar'), 'custom-image', RESIM)
        ad, alt = [e for e in kart.iter('object') if e.get('class') == 'GtkLabel']
        ozellik(ad, 'label', KISI)
        ozellik(alt, 'label', D('Yerel hesap', 'Local account'))
        kutu.append(cocuk(kart))
    kutu.append(cocuk(giris))
    tv = ust(k, ust(k, baslik))
    tv.insert(list(tv).index(ust(k, bar)), cocuk(kutu, 'top'))


SAYFA = [0]


def ayar_sayfa(k):
    """her ayar sayfasında adı içeriğin üstünde büyük ve solda"""
    n = 0
    for tv in list(k.iter('object')):
        if tv.get('class') != 'AdwToolbarView':
            continue
        # en yakın sayfa; araya iletişim kutusu girerse dokunma
        sayfa = tv
        while sayfa.tag not in ('interface', 'template') and sayfa.get('class') not in ('AdwNavigationPage', 'AdwDialog', 'AdwWindow'):
            sayfa = ust(k, sayfa)
        if sayfa.get('class') != 'AdwNavigationPage' and sayfa.get('parent') not in ('AdwNavigationPage', 'CcPanel'):
            continue
        hb = [c for c in tv.findall('child') if c.get('type') == 'top' and c[0].get('class') == 'AdwHeaderBar']
        if not hb:
            continue
        hb = hb[-1]
        if sayfa.tag == 'template':
            sid = sayfa.get('class')
        elif sayfa.get('id'):
            sid = sayfa.get('id')
        else:
            SAYFA[0] += 1
            sid = f'win_sayfa_{SAYFA[0]}'
            sayfa.set('id', sid)
        if any(c.get('type') == 'title' for c in hb[0].findall('child')) or \
                any(q.get('name') == 'title-widget' for q in hb[0].findall('property')):
            # başlıkta sekme olabilir (Fare, Güç): onlar kalsın, yalnız ikinci kez yazan ad gizlensin
            for w in hb[0].iter('object'):
                if w.get('class') == 'AdwWindowTitle':
                    sinif(w, 'win-gizli')
        else:
            ozellik(hb[0], 'show-title', 'false')
        bas = X('<object class="AdwClamp"><property name="maximum-size">1000</property><property name="tightening-threshold">1000</property>'
                '<child><object class="GtkLabel"><property name="xalign">0</property><property name="ellipsize">3</property>'
                f'<property name="label" bind-source="{sid}" bind-property="title" bind-flags="sync-create"/>'
                '<style><class name="win-sayfa-adi"/></style></object></child></object>')
        tv.insert(list(tv).index(hb) + 1, cocuk(bas, 'top'))
        n += 1
    if not n:
        raise Olmadi('başlıklı sayfa yok')


# ---------------------------------------------------------------- Görev Yöneticisi, Saat
def yan_menu(k, stack, genislik=200):
    """AdwViewStack'in yanına Windows'taki gibi soldan gezinme listesi"""
    if ADW < 9:
        raise Olmadi('yan menü için libadwaita 1.9 gerekir')
    sar = ust(k, stack)
    sar.remove(stack)
    kutu = X(f'''<object class="GtkBox">
      <child><object class="GtkScrolledWindow"><property name="hscrollbar-policy">2</property><property name="width-request">{genislik}</property>
        <property name="child"><object class="AdwViewSwitcherSidebar"><property name="stack">{stack.get("id")}</property></object></property>
        <style><class name="win-yan"/></style></object></child></object>''')
    ozellik(stack, 'hexpand', 'true')
    sinif(stack, 'win-icerik')
    kutu.append(cocuk(stack))
    sar.append(kutu)


def baslik_adi(hb, ad):
    hb.append(cocuk(X(ETIKET.format(ad, '<class name="win-pencere-adi"/>')), 'start'))


def gorev(k):
    p = pencere(k)
    sinif(p, 'win-gorevyon')
    ozellik(nesne(k, id='view_switcher'), 'visible', 'false')
    hb = nesne(k, id='header_bar')
    ad = X(ETIKET.format(DX('Görev Yöneticisi', 'Task Manager'), '<class name="win-pencere-adi"/>'))
    hb.insert(0, cocuk(ad, 'start'))
    yan_menu(k, nesne(k, id='stack'))


def saat(k):
    p = pencere(k)
    sinif(p, 'win-saat')
    for bp in k.iter('object'):
        if bp.get('class') == 'AdwBreakpoint':
            bp.find('condition').text = 'min-width: 1px'
            for s in bp.findall('setter'):
                if s.get('property') == 'reveal':
                    bp.remove(s)
    ozellik(p, 'width-request', '560')
    yan_menu(k, nesne(k, id='stack'), 190)


# ---------------------------------------------------------------- Not Defteri, Terminal
def sekmeler():
    """Soldan başlayan, sayısı kadar yer kaplayan sekmeler. AdwTabBar bunu kendisi yapamadığı için
    genişliği görünmez bir liste verir: her sekmeye bir öğe, sığmazsa daralır."""
    k = X("""<object class="GtkOverlay"><property name="child"><object class="GtkScrolledWindow">
        <property name="hscrollbar-policy">3</property><property name="vscrollbar-policy">2</property>
        <property name="propagate-natural-width">true</property><property name="can-target">false</property>
        <property name="can-focus">false</property><property name="opacity">0</property><property name="focusable">false</property>
        <property name="child"><object class="GtkListView"><property name="orientation">horizontal</property>
          <property name="can-focus">false</property><style><class name="win-olcu"/></style>
          <property name="model"><object class="GtkNoSelection"><binding name="model"><lookup name="pages">tab_view</lookup></binding></object></property>
          <property name="factory"><object class="GtkBuilderListItemFactory"><property name="bytes"/></object></property>
        </object></property></object></property>
      <child type="overlay"><object class="AdwTabBar"><property name="view">tab_view</property><property name="autohide">false</property>
        <property name="expand-tabs">true</property><style><class name="inline"/><class name="win-sekmeler"/></style></object></child>
      </object>""")
    [p for p in k.iter('property') if p.get('name') == 'bytes'][0].text = (
        '<?xml version="1.0" encoding="UTF-8"?><interface><template class="GtkListItem"><property name="child">'
        '<object class="GtkBox"><property name="width-request">210</property></object></property></template></interface>')
    return k


def sekme_kutusu(hb, arti):
    kutu = X('<object class="GtkBox"><style><class name="win-sekme-kutu"/></style></object>')
    for e in (sekmeler(), arti):
        kutu.append(cocuk(e))
    hb.append(cocuk(kutu, 'start'))
    return kutu


def not_defteri(k):
    sinif(pencere(k), 'win-not')
    hb, bar = nesne(k, id='header_bar'), nesne(k, id='tab_bar')
    ozellik(hb, 'show-title', 'false')
    sekme_kutusu(hb, cikar(k, nesne(k, id='new_button')))
    # ikinci satır: Aç · … · belge ayarları, menü
    yuva = ust(k, bar)
    yuva.remove(bar)
    ozellik(bar, 'visible', 'false')
    satir = X('<object class="GtkBox"><style><class name="win-arac"/></style></object>')
    ac = cikar(k, nesne(k, id='open_menu_button'))
    ozellik(ac, 'hexpand', 'true')
    ozellik(ac, 'halign', 'start')
    for e in (ac, cikar(k, nesne(k, id='properties_button' if varmi(k, 'properties_button') else 'options_menu')), cikar(k, nesne(k, id='primary_menu'))):
        satir.append(cocuk(e))
    kap = X('<object class="GtkBox"><property name="orientation">vertical</property></object>')
    kap.append(cocuk(satir))
    kap.append(cocuk(bar))
    yuva.append(kap)


def terminal(k):
    sinif(pencere(k), 'win-terminal')
    hb = nesne(k, id='header_bar')
    ozellik(hb, 'show-title', 'false')
    kutu = sekme_kutusu(hb, cikar(k, nesne(k, id='new_tab_box')))
    bar = nesne(k, id='tab_bar')
    ust(k, bar).remove(bar)
    # uygulama kendi sekme çubuğunu açıp kapatabilsin diye duruyor ama yer kaplamıyor
    gizli = X('<object class="AdwBin"><property name="visible">false</property></object>')
    gizli.append(cocuk(bar))
    kutu.append(cocuk(gizli))


# ---------------------------------------------------------------- Dosya Gezgini
def arac(simge, eylem, tr, en):
    return X(f'<object class="GtkButton"><property name="icon-name">{simge}</property><property name="action-name">{eylem}</property>'
             f'<property name="tooltip-text">{DX(tr, en)}</property><property name="focus-on-click">false</property></object>')


def acilir(simge, tr, en, menu, simge_sinifi='win-komut-simge'):
    """simge + yazı + ok: komut çubuğundaki açılır düğme"""
    return X(f"""<object class="GtkMenuButton"><property name="menu-model">{menu}</property><property name="focus-on-click">false</property>
      <property name="child"><object class="GtkBox"><property name="spacing">8</property>
        <child><object class="GtkImage"><property name="icon-name">{simge}</property><style><class name="{simge_sinifi}"/></style></object></child>
        <child><object class="GtkLabel"><property name="label">{DX(tr, en)}</property></object></child>
        <child><object class="GtkImage"><property name="icon-name">pan-down-symbolic</property><style><class name="win-ok"/></style></object></child>
      </object></property></object>""")


def oge(tr, en, eylem, hedef=None):
    h = f'<attribute name="target" type="(sb)">{hedef}</attribute>' if hedef else ''
    return f'<item><attribute name="label">{DX(tr, en)}</attribute><attribute name="action">{eylem}</attribute>{h}</item>'


CIZGI = '<object class="GtkSeparator"><property name="orientation">vertical</property><style><class name="win-ayrac"/></style></object>'


def tuslar(ciftler, ek=''):
    """Windows'un Dosya Gezgini tuşları (Nautilus'un kendi tuşlarına ek)"""
    return cocuk(X('<object class="GtkShortcutController">' + ek + ''.join(
        f'<child><object class="GtkShortcut"><property name="trigger">{t}</property><property name="action">action({e})</property></object></child>'
        for t, e in ciftler) + '</object>'))


def gezgin(k):
    """üstte sekmeler, altında adres satırı, onun altında komut çubuğu; sol liste ve içerik en altta"""
    p = pencere(k)
    p.append(tuslar((('F3', 'slot.focus-search'), ('&lt;Control&gt;e', 'slot.focus-search'), ('BackSpace', 'slot.back'))))
    sv, tb, bar = nesne(k, id='split_view'), nesne(k, id='toolbar'), nesne(k, id='tab_bar')
    # sol listenin kendi başlığı kalkar, ana menü komut çubuğunun sonuna gider
    yan = ust(k, ust(k, nesne(k, id='places_sidebar')))
    yan_ust = [c for c in yan.findall('child') if c.get('type') == 'top'][0]
    menu = [e for e in yan_ust.iter('object') if e.get('class') == 'GtkMenuButton'][0]
    cikar(yan_ust, menu)
    yan.remove(yan_ust)
    cikar(k, tb)
    # GNOME 46: adres araçları tek özellikle açılır, ayrı ayrı kapatılamaz
    if not any(q.get('name') == 'show-toolbar-children' for q in tb.findall('property')):
        for ad in ('show-view-controls', 'show-history-controls'):
            ozellik(tb, ad, 'false')
    cikar(k, bar)
    ozellik(bar, 'visible', 'false')
    hb = X('<object class="AdwHeaderBar"><property name="show-title">false</property></object>')
    arti = arac('list-add-symbolic', 'win.new-tab', 'Yeni sekme', 'New tab')
    sinif(arti, 'flat')
    kutu = sekme_kutusu(hb, arti)
    gizli = X('<object class="AdwBin"><property name="visible">false</property></object>')
    gizli.append(cocuk(bar))
    kutu.append(cocuk(gizli))
    bas = list(k).index(p)
    for m in (f"""<menu id="win_yeni"><section>{oge('Klasör', 'Folder', 'view.new-folder')}</section>
                <section>{oge('Yeni sekme', 'New tab', 'win.new-tab')}{oge('Yeni pencere', 'New window', 'app.clone-window')}</section></menu>""",
              f"""<menu id="win_sirala"><section>{oge('Ad (A-Z)', 'Name (A-Z)', 'view.sort', "('name',false)")}{oge('Ad (Z-A)', 'Name (Z-A)', 'view.sort', "('name',true)")}</section>
                <section>{oge('Değiştirme tarihi (önce yeni)', 'Date modified (newest)', 'view.sort', "('date_modified',true)")}{oge('Değiştirme tarihi (önce eski)', 'Date modified (oldest)', 'view.sort', "('date_modified',false)")}</section>
                <section>{oge('Tür', 'Type', 'view.sort', "('type',false)")}{oge('Boyut', 'Size', 'view.sort', "('size',true)")}</section></menu>"""):
        k.insert(bas, X(m))
    kom = X('<object class="GtkBox"><style><class name="win-komutlar"/></style></object>')
    gor = X('<object class="NautilusViewControls"><property name="window-slot" bind-source="NautilusWindow" bind-property="active-slot" bind-flags="sync-create"/></object>')
    bosluk = X('<object class="GtkBox"><property name="hexpand">true</property></object>')
    for e in (acilir('list-add-symbolic', 'Yeni', 'New', 'win_yeni', 'win-mavi'), X(CIZGI),
              arac('edit-cut-symbolic', 'view.cut', 'Kes', 'Cut'), arac('edit-copy-symbolic', 'view.copy', 'Kopyala', 'Copy'),
              arac('edit-paste-symbolic', 'view.paste', 'Yapıştır', 'Paste'), arac('document-edit-symbolic', 'view.rename', 'Yeniden adlandır', 'Rename'),
              arac('win-sil-symbolic', 'view.move-to-trash', 'Sil', 'Delete'), X(CIZGI),
              acilir('view-sort-descending-symbolic', 'Sırala', 'Sort', 'win_sirala'), gor, bosluk,
              arac('document-properties-symbolic', 'view.properties', 'Özellikler', 'Properties'), menu):
        kom.append(cocuk(e))
    dis = X('<object class="AdwToolbarView"/>')
    for e in (hb, tb, kom):
        dis.append(cocuk(e, 'top'))
    sar = ust(k, sv)
    sar.remove(sv)
    ET.SubElement(dis, 'property', name='content').append(sv)
    sar.append(dis)
    for st in [s for s in k.iter('setter') if s.get('object') in ('action_bar', 'toolbar') and s.get('property') != 'show-sidebar-button']:
        ust(k, st).remove(st)


def gezgin_adres(k):
    """geri · ileri · yukarı · yenile | adres | arama kutusu (dosya seçme penceresi de bunu kullanır)"""
    hb = nesne(k, 'AdwHeaderBar')
    eski = any(q.get('bind-property') == 'show-toolbar-children' for q in hb.iter('property'))     # GNOME 46
    sar = ust(k, hb)
    sar.remove(hb)
    c = {'end': []}
    for e in hb.findall('child'):
        c.setdefault(e.get('type'), []).append(e[0])
    kutu = X('<object class="GtkBox"><style><class name="win-adres"/></style></object>')
    gecmis = nesne(hb, id='history_controls_stack')
    for q in gecmis.findall('property'):
        if q.get('name') == 'visible':
            gecmis.remove(q)
    baslik = c['title'][0]
    ozellik(baslik, 'hexpand', 'true')
    ozellik(nesne(baslik, id='toolbar_switcher'), 'hexpand', 'true')
    ara = nesne(baslik, id='search_button')
    for q in ara.findall('property'):
        if q.get('name') in ('icon-name', 'halign'):
            ara.remove(q)
    sinif(ara, 'win-ara')
    ara.append(X(f"""<property name="child"><object class="GtkBox"><property name="spacing">8</property>
      <child><object class="GtkLabel"><property name="label">{DX('Ara', 'Search')}</property><property name="xalign">0</property><property name="hexpand">true</property></object></child>
      <child><object class="GtkImage"><property name="icon-name">edit-find-symbolic</property></object></child></object></property>"""))
    # ana pencerede başlık düğmeleri sekme satırında; dosya seçme penceresinde burada
    # (46'da bu pencere yok; sağdaki görünüm düğmeleri zaten komut çubuğunda)
    if eski:
        c['end'] = []
    pk = X('''<object class="GtkWindowControls"><property name="side">end</property>
      <property name="visible" bind-source="NautilusToolbar" bind-property="show-history-controls" bind-flags="sync-create"/></object>''')
    for e in c['start'] + [arac('go-up-symbolic', 'slot.up', 'Yukarı', 'Up'), arac('view-refresh-symbolic', 'slot.reload', 'Yenile', 'Refresh'), baslik] + c['end'][::-1] + ([] if eski else [pk]):
        kutu.append(cocuk(e))
    tut = X('<object class="GtkWindowHandle"/>')
    ET.SubElement(tut, 'property', name='child').append(kutu)
    sar.append(tut)
    # adres satırına yazma: eylem bu araca bağlı, tuş pencerenin her yerinde geçerli
    k.find('template').append(tuslar((('F4', 'toolbar.edit-location'), ('&lt;Alt&gt;d', 'toolbar.edit-location')),
                                     '<property name="scope">global</property>'))


# ---------------------------------------------------------------- Hesap Makinesi
def hesap(k):
    sinif(pencere(k), 'win-hesap')
    # solda kip adı, geri al / yinele sağda
    hb, menu = nesne(k, id='headerbar'), nesne(k, id='menu_button')
    ozellik(hb, 'show-title', 'false')
    ozellik(menu, 'can-shrink', 'false')
    ust(k, menu).set('type', 'start')
    for id in filter(lambda i: varmi(k, i), ('undo_button', 'redo_button')):       # GNOME 46'da yinele düğmesi yok
        ust(k, nesne(k, id=id)).set('type', 'end')


def tercih_sayfasi(k):
    """bütün libadwaita ayar sayfaları: Windows'taki gibi geniş satırlar"""
    c = nesne(k, 'AdwClamp')
    ozellik(c, 'maximum-size', '1000')
    ozellik(c, 'tightening-threshold', '1000')


def yalniz(ad):
    return lambda k: sinif(pencere(k), ad)


ISLER = [   # (dosya, kaynak yolu eşleşmesi, işlem)
    ('/usr/bin/gnome-control-center', lambda p: p.endswith('/cc-window.ui'), ayar_pencere),
    ('/usr/bin/gnome-control-center', lambda p: p.endswith(('-panel.ui', '-page.ui')), ayar_sayfa),
    ('/usr/bin/gnome-system-monitor', lambda p: p.endswith('/interface.ui'), gorev),
    ('/usr/bin/gnome-clocks', lambda p: p.endswith('/ui/window.ui'), saat),
    ('/usr/bin/gnome-text-editor', lambda p: p.endswith('/editor-window.ui'), not_defteri),
    ('/usr/bin/ptyxis', lambda p: p.endswith('/ptyxis-window.ui'), terminal),
    ('/usr/bin/nautilus', lambda p: p.endswith('/ui/nautilus-window.ui'), gezgin),
    ('/usr/bin/nautilus', lambda p: p.endswith('/ui/nautilus-toolbar.ui'), gezgin_adres),
    ('/usr/bin/gnome-calculator', lambda p: p.endswith('/math-window.ui'), hesap),
    (LIBADW, lambda p: p.endswith('/adw-preferences-page.ui'), tercih_sayfasi),
]


def main():
    kaydet = HEDEF == '--kaydet'
    try:
        denendi = json.load(open(OZET))
    except (OSError, ValueError):
        denendi = {}
    if kaydet:
        # önceki sürümlerin özetleri kalır: aynı paket birden çok GNOME sürümünde çalışır
        for f, uyar, _ in ISLER:
            for r in kaynaklar(f) if os.path.exists(f) else ():
                for p in filter(uyar, dosyalar(r)):
                    o, eski = hashlib.sha1(r.lookup_data(p, 0).get_data()).hexdigest(), denendi.get(p, [])
                    eski = [eski] if isinstance(eski, str) else eski
                    denendi[p] = eski if o in eski else eski + [o]
        with open(OZET, 'w') as f:
            json.dump(denendi, f, indent=0, sort_keys=True)
        return
    os.makedirs(os.path.dirname(HEDEF), exist_ok=True)
    gecici = tempfile.mkdtemp(prefix='uyg-', dir=os.path.dirname(HEDEF))
    kayit, yazilan = {}, 0
    for dosya, uyar, islem in ISLER:
        if not os.path.exists(dosya):
            continue
        if dosya not in kayit:
            kayit[dosya] = {p: r for r in kaynaklar(dosya) for p in dosyalar(r)}
        for yol, res in kayit[dosya].items():
            if not uyar(yol):
                continue
            try:
                veri = res.lookup_data(yol, 0).get_data()
                if hashlib.sha1(veri).hexdigest() not in denendi.get(yol, ()):
                    raise Olmadi('uygulama güncellenmiş, bu sürüm denenmedi')
                kok = ET.fromstring(veri)
                kimlik = lambda: {e.get('id') for e in kok.iter() if e.get('id')}
                once = kimlik()
                islem(kok)
                if once - kimlik():
                    raise Olmadi(f'eksik kimlik: {once - kimlik()}')
            except (Olmadi, ET.ParseError, IndexError, AttributeError, GLib.Error) as e:
                print(f'atlandı {yol}: {e}', file=sys.stderr)
                continue
            hedef = gecici + yol
            os.makedirs(os.path.dirname(hedef), exist_ok=True)
            ET.ElementTree(kok).write(hedef, encoding='UTF-8', xml_declaration=True)
            yazilan += 1
    # klasör hiç eksik kalmasın: eskisi kenara, yenisi yerine, sonra eskisi silinir
    eski = gecici + '.eski'
    try:
        os.rename(HEDEF, eski)
    except FileNotFoundError:
        eski = ''
    try:
        os.rename(gecici, HEDEF)
    except OSError:
        if eski:
            os.rename(eski, HEDEF)
        shutil.rmtree(gecici, ignore_errors=True)
        raise
    shutil.rmtree(eski, ignore_errors=True) if eski else None
    print(f'/org/gnome={HEDEF}/org/gnome' if yazilan else '')


main()
