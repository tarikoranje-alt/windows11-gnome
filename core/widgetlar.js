// Widget panelindeki kartlar. Her tür: ad, simge, ne işe yaradığı, ayarları ve kur(ic, w, pano).
// kur() kartın içini doldurur; dönen nesnede saniye() her saniye, kapan() kart kalkarken çağrılır.
// İnternete kendisi çıkmaz: hava bilgisi GNOME'un kendi istemcisinden, çalan parça D-Bus'tan (MPRIS) okunur.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GWeather from 'gi://GWeather';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {cev, dil, ondalik, saatYaz, yuzde} from './dil.js';
import {conf, gorevYoneticisi, uygAc} from './win-ortak.js';
import {telefonKur} from './telefon.js';
import {sesCal} from './sesler.js';

const V = Clutter.Orientation.VERTICAL;
const ORTA = Clutter.ActorAlign.CENTER;
const BAS = Clutter.ActorAlign.START;
export const EN = 261;                      // kartın içindeki yazı alanının eni
const YAPILACAK = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'yapilacaklar.json']);

export function oku(yol) {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(yol)[1]);
    } catch {
        return '';
    }
}

// ------------------------------------------------------------------ küçük parçalar
const kutu = (o = {}) => new St.BoxLayout({x_expand: true, ...o});
const simge = (icon_name, icon_size = 16) => new St.Icon({icon_name, icon_size, y_align: ORTA});
function yazi(text, o = {}) {
    const {sar, ...k} = o;
    const l = new St.Label({text, ...k});
    if (sar)
        l.clutter_text.set({line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR, ellipsize: Pango.EllipsizeMode.NONE});
    return l;
}
function dugme(o, fn) {
    const b = new St.Button({can_focus: true, ...o});
    b.connect('clicked', fn);
    return b;
}
const alt = (label, fn) => dugme({style_class: 'win-start-more', label, x_align: BAS}, fn);
const yuvarlak = (ad, icon, fn, boy = 16) => dugme({style_class: 'win-pano-ikon', accessible_name: ad, child: simge(icon, boy), y_align: ORTA}, fn);

// ------------------------------------------------------------------ hava
export const havaIstemci = () => Main.panel.statusArea.dateMenu?._weatherItem?._weatherClient ?? null;
const birim = () => ({c: GWeather.TemperatureUnit.CENTIGRADE, f: GWeather.TemperatureUnit.FAHRENHEIT})[conf.havaBirim] ?? GWeather.TemperatureUnit.DEFAULT;
const derece = i => {
    const [ok, d] = i.get_value_temp(birim());
    return ok ? `${Math.round(d)}°` : '';
};

// {derece, simge, yer, info} ya da null
export function hava() {
    try {
        const h = havaIstemci();
        if (!h?.available || !h.hasLocation || h.loading || !h.info?.is_valid())
            return null;
        return {derece: derece(h.info) || h.info.get_temp_summary(), simge: h.info.get_symbolic_icon_name(),
            yer: h.info.get_location()?.get_name() ?? '', info: h.info};
    } catch (e) {
        logError(e, 'Windows11: hava');
        return null;
    }
}

function tahminler(info) {
    const simdi = Date.now() / 1000, son = [];
    let en = simdi + 3600;
    for (const i of info.get_forecast_list()) {
        const [ok, t] = i.get_value_update();
        if (!ok || t < en)
            continue;
        son.push([t, i]);
        en = t + 3 * 3600;
        if (son.length === 5)
            break;
    }
    return son;
}

function havaKur(ic, w, pano) {
    const yer = kutu({orientation: V, style_class: 'win-pano-sutun'});
    ic.add_child(yer);
    const doldur = () => {
        yer.destroy_all_children();
        const h = hava();
        if (h) {
            const b = kutu({style_class: 'win-row-box'});
            b.add_child(simge(h.simge, 44));
            b.add_child(yazi(h.derece, {style_class: 'win-pano-derece', y_align: ORTA}));
            if (w.ayrinti !== false) {
                const s = kutu({orientation: V, y_align: ORTA});
                s.add_child(yazi(cev('Nem: {0}', h.info.get_humidity()), {style_class: 'win-row-sub'}));
                s.add_child(yazi(cev('Rüzgâr: {0}', h.info.get_wind()), {style_class: 'win-row-sub'}));
                b.add_child(s);
            }
            yer.add_child(b);
            yer.add_child(yazi(h.yer, {style_class: 'win-row-sub'}));
            const l = w.tahmin === false ? [] : tahminler(h.info);
            if (l.length) {
                const t = kutu({style_class: 'win-pano-tahmin'});
                for (const [sn, i] of l) {
                    const s = kutu({orientation: V, style_class: 'win-pano-olcum'});
                    const o = {x_align: ORTA};
                    s.add_child(yazi(saatYaz(GLib.DateTime.new_from_unix_local(sn)), {style_class: 'win-row-sub', ...o}));
                    s.add_child(new St.Icon({icon_name: i.get_symbolic_icon_name(), icon_size: 20, ...o}));
                    s.add_child(yazi(derece(i), o));
                    t.add_child(s);
                }
                yer.add_child(t);
            }
        } else {
            yer.add_child(yazi(havaIstemci()?.hasLocation ? cev('Hava bilgisi alınıyor ya da şu an ulaşılamıyor.')
                : cev('Konum seçilmemiş. Hava Durumu uygulamasında şehrini seçince burada ve görev çubuğunda görünür.'),
            {style_class: 'win-row-sub', sar: true}));
        }
        yer.add_child(alt(h ? cev('Tahmini aç') : cev('Hava Durumu'), () => {
            pano.close();
            uygAc(['org.gnome.Weather.desktop'], 'Hava Durumu');
        }));
    };
    doldur();
    const c = havaIstemci(), id = c?.connect('changed', () => pano.dene(doldur)) ?? 0;
    return {kapan: () => id && c.disconnect(id)};
}

// ------------------------------------------------------------------ sistem
function sistemKur(ic, w, pano) {
    const olc = {};
    const goster = w.olcum ?? ['cpu', 'ram', 'disk', 'pil'];
    for (const [k, ad] of [['cpu', cev('İşlemci')], ['ram', cev('Bellek')], ['disk', cev('Disk')], ['pil', cev('Pil')], ['ag', cev('Ağ')]]) {
        if (!goster.includes(k))
            continue;
        const s = kutu({orientation: V, style_class: 'win-pano-olcum'});
        const b = kutu();
        b.add_child(yazi(ad, {x_expand: true}));
        const deger = yazi('', {style_class: 'win-pano-deger'});
        b.add_child(deger);
        s.add_child(b);
        const dolu = new St.Widget({style_class: 'win-pano-dolu', width: 1});
        if (k !== 'ag') {
            const cubuk = new St.Widget({style_class: 'win-pano-cubuk', width: EN});
            cubuk.add_child(dolu);
            s.add_child(cubuk);
        }
        ic.add_child(s);
        olc[k] = {deger, dolu, s};
    }
    ic.add_child(alt(cev('Görev Yöneticisi'), () => {
        pano.close();
        gorevYoneticisi();
    }));
    const yaz = (k, oran, t) => {
        const o = olc[k];
        if (!o)
            return;
        o.deger.text = t;
        o.dolu.ease({width: Math.max(1, Math.round(EN * Math.max(0, Math.min(1, oran || 0)))), duration: 300, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    };
    let cpu = null, ag = null, bitti = false, sayi = 0;
    const hiz = b => (b >= 1e6 ? `${ondalik(b / 1e6)} MB/s` : `${Math.round(b / 1e3)} KB/s`);
    const saniye = () => {
        const c = oku('/proc/stat').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
        const top = c.reduce((a, b) => a + b, 0), bos = c[3] + c[4];
        const dt = cpu ? top - cpu[0] : 0;
        if (!cpu)
            yaz('cpu', 0, '…');
        else if (dt > 0)
            yaz('cpu', 1 - (bos - cpu[1]) / dt, yuzde(100 * (1 - (bos - cpu[1]) / dt)));
        cpu = [top, bos];
        const m = oku('/proc/meminfo');
        const al = k => Number(m.match(new RegExp(`${k}:\\s+(\\d+)`))?.[1] ?? 0) / 1048576;
        const T = al('MemTotal'), K = T - al('MemAvailable');
        yaz('ram', T ? K / T : 0, `${ondalik(K)} / ${ondalik(T)} GB`);
        if (olc.ag) {
            // sanal ve iç arabirimler sayılmaz
            const t = oku('/proc/net/dev').split('\n').slice(2).map(s => s.trim().split(/[:\s]+/))
                .filter(s => /^(wl|en|eth|ww|usb)/.test(s[0])).reduce((a, s) => [a[0] + Number(s[1]), a[1] + Number(s[9])], [0, 0]);
            const z = GLib.get_monotonic_time() / 1e6, gecen = ag ? z - ag[2] : 0;
            if (!ag || gecen > 0) {
                // arabirim çıkarılınca toplam geriler: eksi hız yazılmasın
                const h = i => hiz(Math.max(0, t[i] - ag[i]) / gecen);
                olc.ag.deger.text = ag ? `↓ ${h(0)}   ↑ ${h(1)}` : '…';
                ag = [...t, z];
            }
        }
        if (sayi++ % 15 === 0) {        // yavaş değişenler
            disk();
            pil();
        }
    };
    const disk = () => {
        if (!olc.disk)
            return;
        Gio.File.new_for_path(GLib.get_home_dir()).query_filesystem_info_async('filesystem::size,filesystem::free', 0, null, (f, r) => {
            try {
                const i = f.query_filesystem_info_finish(r);
                const T = i.get_attribute_uint64('filesystem::size'), B = i.get_attribute_uint64('filesystem::free');
                if (!bitti)         // bellek gibi 1024'lük: Windows'taki GB
                    yaz('disk', 1 - B / T, cev('{0} GB boş', Math.round(B / 1024 ** 3)));
            } catch {}
        });
    };
    const pil = () => {
        if (!olc.pil)
            return;
        const p = Main.panel.statusArea.quickSettings?._system?._systemItem?._powerToggle?._proxy;
        olc.pil.s.visible = !!p?.IsPresent;
        if (p?.IsPresent)
            yaz('pil', p.Percentage / 100, `${yuzde(p.Percentage)}${p.State === 1 ? ` · ${cev('şarj oluyor')}` : ''}`);
    };
    saniye();
    return {saniye, kapan: () => (bitti = true)};
}

// ------------------------------------------------------------------ yapılacaklar
function yapKur(ic) {
    let liste_ = [];
    try {
        const l = JSON.parse(oku(YAPILACAK));
        liste_ = Array.isArray(l) ? l : [];
    } catch {}
    const giris = new St.Entry({style_class: 'win-pano-giris', hint_text: cev('Görev ekle'), can_focus: true, x_expand: true});
    const liste = kutu({orientation: V});
    const yaz = l => {
        liste_ = l;
        GLib.mkdir_with_parents(GLib.path_get_dirname(YAPILACAK), 0o755);
        GLib.file_set_contents(YAPILACAK, JSON.stringify(l));
        doldur();
    };
    const doldur = () => {
        liste.destroy_all_children();
        const l = liste_;
        if (!l.length)
            liste.add_child(yazi(cev('Liste boş'), {style_class: 'win-row-sub win-empty'}));
        l.forEach((g, i) => {
            const s = kutu({style_class: 'win-pano-gorev'});
            const h = kutu({style_class: 'win-pano-kart-ust'});
            h.add_child(simge(g.bitti ? 'checkbox-checked-symbolic' : 'checkbox-symbolic'));
            h.add_child(yazi(g.ad, {sar: true, x_expand: true, y_align: ORTA, opacity: g.bitti ? 130 : 255}));
            s.add_child(dugme({style_class: 'win-app-row', x_expand: true, child: h},
                () => yaz(liste_.map((o, j) => (j === i ? {...o, bitti: !o.bitti} : o)))));
            s.add_child(dugme({style_class: 'win-oniz-kapat', y_align: ORTA, accessible_name: cev('Kaldır'), child: simge('window-close-symbolic', 12)},
                () => yaz(liste_.filter((o, j) => j !== i))));
            liste.add_child(s);
        });
    };
    giris.clutter_text.connect('activate', () => {
        const t = giris.get_text().trim();
        if (!t)
            return;
        giris.set_text('');
        yaz([...liste_, {ad: t, bitti: false}]);
    });
    ic.add_child(giris);
    ic.add_child(liste);
    doldur();
}

// ------------------------------------------------------------------ son dosyalar
function dosyaKur(ic, w, pano) {
    const ds = pano.yardim.recentFiles(w.sayi ?? 5);
    if (!ds.length)
        ic.add_child(yazi(cev('Son açılan dosya yok'), {style_class: 'win-row-sub win-empty'}));
    for (const f of ds) {
        ic.add_child(pano.win.start._row(f.gicon, f.name, pano.yardim.relTime(f.time), () => {
            pano.close();
            pano.yardim.launchUri(f.uri);
        }));
    }
}

// ------------------------------------------------------------------ dünya saati
const SEHIRLER = [['Europe/Istanbul', 'İstanbul'], ['Europe/London', 'Londra'], ['Europe/Berlin', 'Berlin'], ['Europe/Amsterdam', 'Amsterdam'],
    ['Europe/Paris', 'Paris'], ['Europe/Madrid', 'Madrid'], ['Europe/Moscow', 'Moskova'], ['Asia/Baku', 'Bakü'], ['Asia/Riyadh', 'Mekke'],
    ['Asia/Dubai', 'Dubai'], ['Asia/Kolkata', 'Yeni Delhi'], ['Asia/Shanghai', 'Pekin'], ['Asia/Seoul', 'Seul'], ['Asia/Tokyo', 'Tokyo'],
    ['Australia/Sydney', 'Sidney'], ['America/New_York', 'New York'], ['America/Chicago', 'Chicago'], ['America/Los_Angeles', 'Los Angeles'],
    ['America/Sao_Paulo', 'São Paulo']];

function saatKur(ic, w) {
    const satir = [];
    for (const [tz, ad] of SEHIRLER.filter(([k]) => (w.sehir ?? ['Europe/Istanbul', 'Europe/London', 'America/New_York']).includes(k))) {
        const z = GLib.TimeZone.new_identifier(tz);
        if (!z)
            continue;
        const b = kutu(), s = kutu({orientation: V, y_align: ORTA});
        s.add_child(yazi(cev(ad)));
        const fark = yazi('', {style_class: 'win-row-sub'}), saat = yazi('', {style_class: 'win-pano-dunya', y_align: ORTA});
        s.add_child(fark);
        b.add_child(s);
        b.add_child(saat);
        ic.add_child(b);
        satir.push([z, fark, saat]);
    }
    if (!satir.length)
        ic.add_child(yazi(cev('Şehir seçilmemiş. Karttaki üç noktadan ekleyebilirsin.'), {style_class: 'win-row-sub', sar: true}));
    const saniye = () => {
        const b = GLib.DateTime.new_now_local();
        for (const [z, fark, saat] of satir) {
            const t = GLib.DateTime.new_now(z);
            const gun = Math.sign((t.get_year() - b.get_year()) * 400 + t.get_day_of_year() - b.get_day_of_year());
            const sa = (t.get_utc_offset() - b.get_utc_offset()) / 3.6e9;
            const y = `${gun > 0 ? cev('Yarın') : gun < 0 ? cev('Dün') : cev('Bugün')}, ${sa ? cev('{0} sa', (sa > 0 ? '+' : '−') + Math.abs(sa).toLocaleString(dil.kod)) : cev('aynı saat')}`;
            if (fark.text !== y)
                fark.text = y;
            const s = saatYaz(t, !!w.saniye);
            if (saat.text !== s)
                saat.text = s;
        }
    };
    saniye();
    return {saniye};
}

// ------------------------------------------------------------------ takvim
function takvimKur(ic) {
    let ay = 0;
    const ust = kutu(), ad = yazi('', {x_expand: true, y_align: ORTA, style_class: 'win-pano-ay'});
    ust.add_child(ad);
    const izgara = new St.Widget({layout_manager: new Clutter.GridLayout({column_homogeneous: true, row_homogeneous: true}), x_expand: true});
    const ciz = () => {
        izgara.destroy_all_children();
        const b = new Date(), ilk = new Date(b.getFullYear(), b.getMonth() + ay, 1);
        ad.text = new Intl.DateTimeFormat(dil.kod, {month: 'long', year: 'numeric'}).format(ilk);
        const hb = Shell.util_get_week_start(), g = izgara.layout_manager;
        const bas = new Date(ilk.getFullYear(), ilk.getMonth(), 1 - (ilk.getDay() - hb + 7) % 7);
        for (let i = 0; i < 49; i++) {
            const d = new Date(bas.getFullYear(), bas.getMonth(), bas.getDate() + (i < 7 ? i : i - 7));
            const l = yazi(i < 7 ? new Intl.DateTimeFormat(dil.kod, {weekday: 'narrow'}).format(d) : `${d.getDate()}`,
                {style_class: `win-pano-gun${i < 7 ? ' bas' : d.toDateString() === b.toDateString() ? ' bugun' : ''}`,
                    opacity: i >= 7 && d.getMonth() !== ilk.getMonth() ? 90 : 255, x_align: ORTA});
            g.attach(l, i % 7, Math.floor(i / 7), 1, 1);
        }
    };
    const git = n => () => {
        ay = n ? ay + n : 0;
        ciz();
    };
    ust.add_child(yuvarlak(cev('Bugün'), 'x-office-calendar-symbolic', git(0), 14));
    ust.add_child(yuvarlak(cev('Önceki ay'), 'go-previous-symbolic', git(-1), 14));
    ust.add_child(yuvarlak(cev('Sonraki ay'), 'go-next-symbolic', git(1), 14));
    ic.add_child(ust);
    ic.add_child(izgara);
    ciz();
}

// ------------------------------------------------------------------ not
function notKur(ic, w, pano) {
    const g = new St.Entry({style_class: 'win-pano-giris win-pano-not', hint_text: cev('Buraya yaz'), text: w.yazi ?? '', can_focus: true, x_expand: true});
    g.clutter_text.set({single_line_mode: false, activatable: false, line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR,
        ellipsize: Pango.EllipsizeMode.NONE});
    let id = 0;
    const kaydet = () => {
        if (id)
            GLib.source_remove(id);
        id = 0;
        pano.koy(w, 'yazi', g.get_text());
    };
    g.clutter_text.connect('text-changed', () => {
        if (id)
            GLib.source_remove(id);
        id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 600, () => {
            id = 0;
            kaydet();
            return GLib.SOURCE_REMOVE;
        });
    });
    ic.add_child(g);
    return {kapan: () => id && kaydet()};
}

// ------------------------------------------------------------------ çalan parça (MPRIS)
function medyaKur(ic) {
    const BAZ = 'org.mpris.MediaPlayer2', YOL = '/org/mpris/MediaPlayer2', bus = Gio.DBus.session, iptal = new Gio.Cancellable();
    const ust = kutu({style_class: 'win-row-box'});
    const kapak = new St.Icon({icon_size: 56, icon_name: 'audio-x-generic-symbolic', style_class: 'win-pano-kapak', y_align: ORTA});
    const s = kutu({orientation: V, y_align: ORTA});
    const ad = yazi(''), kim = yazi('', {style_class: 'win-row-sub', sar: true});
    s.add_child(ad);
    s.add_child(kim);
    ust.add_child(kapak);
    ust.add_child(s);
    ic.add_child(ust);
    let calan = null, id = 0;
    const cagir = (hedef, yol, arayuz, islev, arg, fn) => bus.call(hedef, yol, arayuz, islev, arg, null, Gio.DBusCallFlags.NO_AUTO_START, 1500, iptal, (c, r) => {
        try {
            fn?.(c.call_finish(r).recursiveUnpack());
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                fn?.(null);
        }
    });
    const komut = k => () => calan && cagir(calan, YOL, `${BAZ}.Player`, k, null);
    const tuslar = kutu({style_class: 'win-pano-tuslar', x_align: ORTA, x_expand: true});
    const oynat = yuvarlak(cev('Oynat ya da duraklat'), 'media-playback-start-symbolic', komut('PlayPause'), 18);
    tuslar.add_child(yuvarlak(cev('Önceki'), 'media-skip-backward-symbolic', komut('Previous')));
    tuslar.add_child(oynat);
    tuslar.add_child(yuvarlak(cev('Sonraki'), 'media-skip-forward-symbolic', komut('Next')));
    ic.add_child(tuslar);
    const goster = p => {
        calan = p?.ad ?? null;
        const m = p?.Metadata ?? {}, kisi = m['xesam:artist'];
        ad.text = calan ? m['xesam:title'] || cev('Adsız parça') : cev('Çalan bir şey yok');
        kim.text = calan ? (Array.isArray(kisi) ? kisi.join(', ') : kisi) || m['xesam:album'] || '' : cev('Müzik ya da video açınca burada görünür.');
        oynat.child.icon_name = p?.PlaybackStatus === 'Playing' ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
        tuslar.visible = !!calan;
        // yalnız bilgisayardaki kapak resmi gösterilir, internetten indirilmez
        const r = `${m['mpris:artUrl'] ?? ''}`;
        kapak.gicon = r.startsWith('file://') ? Gio.FileIcon.new(Gio.File.new_for_uri(r)) : Gio.ThemedIcon.new('audio-x-generic-symbolic');
    };
    const tara = () => cagir('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames', null, r => {
        const l = (r?.[0] ?? []).filter(n => n.startsWith(`${BAZ}.`));
        if (!l.length) {
            goster(null);
            return;
        }
        const son = [];
        let kalan = l.length;
        for (const n of l) {
            cagir(n, YOL, 'org.freedesktop.DBus.Properties', 'GetAll', new GLib.Variant('(s)', [`${BAZ}.Player`]), p => {
                if (p)
                    son.push({...p[0], ad: n});
                if (!--kalan)
                    goster(son.find(o => o.PlaybackStatus === 'Playing') ?? son.find(o => o.ad === calan) ?? son[0] ?? null);
            });
        }
    });
    const sonra = () => {
        id ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
            id = 0;
            tara();
            return GLib.SOURCE_REMOVE;
        });
    };
    const abone = [
        bus.signal_subscribe(null, 'org.freedesktop.DBus.Properties', 'PropertiesChanged', YOL, null, Gio.DBusSignalFlags.NONE, sonra),
        bus.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged', '/org/freedesktop/DBus', BAZ,
            Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE, sonra)];
    goster(null);
    tara();
    return {kapan: () => {
        iptal.cancel();
        abone.forEach(a => bus.signal_unsubscribe(a));
        if (id)
            GLib.source_remove(id);
        id = 0;
    }};
}

// ------------------------------------------------------------------ zamanlayıcı
// Panel kapanınca da sürer; bu yüzden sayaç kartta değil burada durur.
const sayac = {bitis: 0, kalan: 5 * 60, id: 0};
export function sayacDur() {
    if (sayac.id)
        GLib.source_remove(sayac.id);
    sayac.id = 0;
    if (sayac.bitis)
        sayac.kalan = Math.max(0, Math.round((sayac.bitis - GLib.get_monotonic_time()) / 1e6));
    sayac.bitis = 0;
}

function zamanKur(ic, w, pano) {
    const say = yazi('', {style_class: 'win-pano-sayac', x_align: ORTA, x_expand: true});
    const kalan = () => (sayac.bitis ? Math.max(0, Math.ceil((sayac.bitis - GLib.get_monotonic_time()) / 1e6)) : sayac.kalan);
    const iki = n => `${n}`.padStart(2, '0');
    const saniye = () => {
        const k = kalan();
        say.text = `${k >= 3600 ? `${Math.floor(k / 3600)}:` : ''}${iki(Math.floor(k / 60) % 60)}:${iki(k % 60)}`;
        basla.child.icon_name = sayac.bitis ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
    };
    const kur = dk => {
        sayacDur();
        sayac.kalan = dk * 60;
        saniye();
    };
    const basla = yuvarlak(cev('Başlat ya da duraklat'), 'media-playback-start-symbolic', () => {
        if (sayac.bitis) {
            sayacDur();
        } else if (sayac.kalan > 0) {
            sayac.bitis = GLib.get_monotonic_time() + sayac.kalan * 1e6;
            sayac.id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, sayac.kalan * 1000, () => {
                sayac.id = 0;
                sayac.bitis = 0;
                sayac.kalan = 5 * 60;
                Main.notify(cev('Süre doldu'), cev('Zamanlayıcı bitti.'));
                sesCal('complete');
                return GLib.SOURCE_REMOVE;
            });
        }
        saniye();
    }, 18);
    const ekle = dk => () => {
        const surdu = !!sayac.bitis;
        sayacDur();
        sayac.kalan = Math.max(60, Math.min(12 * 3600, sayac.kalan + dk * 60));
        saniye();
        if (surdu)
            basla.emit('clicked', 1);
    };
    ic.add_child(say);
    const t = kutu({style_class: 'win-pano-tuslar', x_align: ORTA, x_expand: true});
    t.add_child(yuvarlak(cev('1 dakika azalt'), 'list-remove-symbolic', ekle(-1)));
    t.add_child(basla);
    t.add_child(yuvarlak(cev('1 dakika ekle'), 'list-add-symbolic', ekle(1)));
    ic.add_child(t);
    const h = kutu({style_class: 'win-segment', x_align: ORTA, x_expand: true});
    for (const dk of [5, 10, 25, 45])
        h.add_child(dugme({style_class: 'win-segment-oge', label: cev('{0} dk', dk)}, () => kur(dk)));
    ic.add_child(h);
    saniye();
    return {saniye};
}

// ------------------------------------------------------------------ hesap makinesi
// toplama, çıkarma, çarpma, bölme, yüzde ve parantez; hatalıysa null
// "1.234,5" ya da "1,234.5" gibi binlik ayraçlı sayıyı düz yaz; tek ayraçlı "1.234" yazının dilindeki anlamını alır
function binlik(s, ondalikNokta) {
    const n = [...s.matchAll(/[.,]/g)].map(m => m[0]);
    if (!n.length)
        return s;
    const son = n.at(-1), ayni = n.every(c => c === son);
    // hangi işaret binlik ayracı
    const b = !ayni ? (son === '.' ? ',' : '.') : n.length > 1 || son !== ondalikNokta ? son : '';
    if (!b || !new RegExp(`^[1-9]\\d{0,2}(\\${b}\\d{3})+([.,]\\d*)?$`).test(s))
        return s;
    return s.replaceAll(b, '');
}

export function hesapla(y, ondalikNokta = '.') {
    const p = y.replace(/\s/g, '').replace(/[\d.,]+/g, s => binlik(s, ondalikNokta)).replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d*\.?\d+|\d+\.|[-+*/()%]|./g) ?? [];
    let i = 0;
    const bir = () => {
        const t = p[i++];
        let v;
        if (t === '-')
            return -bir();
        if (t === '+')
            return bir();
        if (t === '(') {
            v = top();
            if (p[i++] !== ')')
                throw new Error();
        } else if (/^[\d.]+$/.test(t ?? '')) {
            v = Number(t);
        } else {
            throw new Error();
        }
        while (p[i] === '%') {
            i++;
            v /= 100;
        }
        return v;
    };
    const carp = () => {
        let v = bir();
        while (p[i] === '*' || p[i] === '/')
            v = p[i++] === '*' ? v * bir() : v / bir();
        return v;
    };
    const top = () => {
        let v = carp();
        while (p[i] === '+' || p[i] === '-')
            v = p[i++] === '+' ? v + carp() : v - carp();
        return v;
    };
    try {
        const v = top();
        return i === p.length && Number.isFinite(v) ? v : null;
    } catch {
        return null;
    }
}

function hesapKur(ic) {
    const g = new St.Entry({style_class: 'win-pano-giris win-pano-hesap', hint_text: '0', can_focus: true, x_expand: true});
    const ayrac = new Intl.NumberFormat(dil.kod).format(1.1)[1];
    let sonuc = false;
    const esit = () => {
        const v = hesapla(g.get_text(), ayrac);
        if (v === null) {
            if (g.get_text())
                g.add_style_class_name('hata');
            return;
        }
        g.set_text(`${Number(v.toPrecision(12))}`.replace('.', ayrac));
        sonuc = true;
    };
    g.clutter_text.connect('activate', esit);
    g.clutter_text.connect('text-changed', () => {
        sonuc = false;
        g.remove_style_class_name('hata');
    });
    ic.add_child(g);
    const izgara = new St.Widget({layout_manager: new Clutter.GridLayout({column_homogeneous: true, column_spacing: 4, row_spacing: 4}), x_expand: true});
    ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', ayrac, '⌫', '='].forEach((t, i) => {
        const b = dugme({label: t, x_expand: true, style_class: `win-hesap-tus${t === '=' ? ' esit' : /[\d.,]/.test(t) ? ' sayi' : ''}`}, () => {
            const y = g.get_text();
            if (t === '=')
                esit();
            else if (t === 'C')
                g.set_text('');
            else if (t === '⌫')
                g.set_text(y.slice(0, -1));
            else
                g.set_text((sonuc && /[\d.,(]/.test(t) ? '' : y) + t);      // sonuçtan sonra rakam: yeni hesap
        });
        izgara.layout_manager.attach(b, i % 4, Math.floor(i / 4), 1, 1);
    });
    ic.add_child(izgara);
}

// ------------------------------------------------------------------ fotoğraf
const resimler = () => GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) ?? GLib.get_home_dir();

function fotoKur(ic, w, pano) {
    const iptal = new Gio.Cancellable();
    const cer = dugme({style_class: 'win-pano-foto', x_align: ORTA, x_expand: true}, () => {
        if (!liste.length)
            return;
        pano.close();
        pano.yardim.launchUri(liste[sira].get_uri());
    });
    const b = kutu(), ad = yazi(cev('Yükleniyor…'), {x_expand: true, y_align: ORTA, style_class: 'win-row-sub'});
    let liste = [], sira = 0;
    const goster = n => () => {
        if (!liste.length)
            return;
        sira = (sira + n + liste.length) % liste.length;
        // St.Icon resmi istenen boyda okur: büyük fotoğraf belleği doldurmaz
        cer.child?.destroy();       // yalnız çıkarmak yetmez: resim bellekte kalırdı
        cer.child = new St.Icon({gicon: Gio.FileIcon.new(liste[sira]), icon_size: EN});
        ad.text = liste[sira].get_basename();
    };
    b.add_child(ad);
    b.add_child(yuvarlak(cev('Önceki'), 'go-previous-symbolic', goster(-1), 14));
    b.add_child(yuvarlak(cev('Sonraki'), 'go-next-symbolic', goster(1), 14));
    ic.add_child(cer);
    ic.add_child(b);
    const d = Gio.File.new_for_path(w.klasor ? GLib.build_filenamev([resimler(), w.klasor]) : resimler());
    d.enumerate_children_async('standard::name,standard::content-type,standard::is-hidden,time::modified', 0, GLib.PRIORITY_LOW, iptal, (o, r) => {
        const l = [];
        try {
            const en = o.enumerate_children_finish(r);
            let i;
            while ((i = en.next_file(null)) && l.length < 2000)
                if (!i.get_is_hidden() && i.get_content_type()?.startsWith('image/'))
                    l.push([i.get_modification_date_time()?.to_unix() ?? 0, o.get_child(i.get_name())]);
            en.close(null);
        } catch (e) {
            if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                return;
        }
        liste = l.sort((x, y) => y[0] - x[0]).map(x => x[1]);
        if (liste.length)
            goster(0)();
        else
            ad.text = cev('Bu klasörde resim yok');
    });
    return {kapan: () => iptal.cancel()};
}

function resimKlasorleri() {
    const l = [];
    try {
        const en = Gio.File.new_for_path(resimler()).enumerate_children('standard::name,standard::type,standard::is-hidden', 0, null);
        let i;
        while ((i = en.next_file(null)) && l.length < 200)
            if (i.get_file_type() === Gio.FileType.DIRECTORY && !i.get_is_hidden())
                l.push(i.get_name());
        en.close(null);
    } catch {}
    return [['', cev('Resimler')], ...l.sort().slice(0, 12).map(a => [a, a])];
}

// ------------------------------------------------------------------ türler
// ayar: sec → biri seçilir, coklu → birden çok, ikisi de yoksa aç/kapat (varsayılan: acik). cok: birden çok eklenebilir.
export const TURLER = {
    hava: {ad: 'Hava durumu', simge: 'weather-few-clouds-symbolic', anlat: 'Şehrindeki hava ve sonraki saatler.', kur: havaKur, ayar: () => [
        {k: 'havaBirim', genel: true, ad: cev('Sıcaklık birimi'), sec: [['oto', cev('Otomatik')], ['c', '°C'], ['f', '°F']], ilk: 'oto'},
        {k: 'ayrinti', ad: cev('Nem ve rüzgâr'), ilk: true}, {k: 'tahmin', ad: cev('Sonraki saatler'), ilk: true}]},
    takvim: {ad: 'Takvim', simge: 'x-office-calendar-symbolic', anlat: 'Ayın günlerine göz at.', kur: takvimKur},
    sistem: {ad: 'Sistem', simge: 'computer-symbolic', anlat: 'İşlemci, bellek, disk, pil ve ağ hızı.', kur: sistemKur, ayar: () => [
        {k: 'olcum', ad: cev('Gösterilenler'), coklu: [['cpu', cev('İşlemci')], ['ram', cev('Bellek')], ['disk', cev('Disk')], ['pil', cev('Pil')], ['ag', cev('Ağ')]],
            ilk: ['cpu', 'ram', 'disk', 'pil']}]},
    yapilacak: {ad: 'Yapılacaklar', simge: 'checkbox-checked-symbolic', anlat: 'İşaretlenebilir yapılacaklar listesi.', kur: yapKur},
    not: {ad: 'Not', simge: 'document-edit-symbolic', anlat: 'Aklındakini yaz. Birden çok not ekleyebilirsin.', kur: notKur, cok: true},
    medya: {ad: 'Çalan parça', simge: 'audio-x-generic-symbolic', anlat: 'Müziği ve videoyu buradan yönet.', kur: medyaKur},
    saat: {ad: 'Dünya saati', simge: 'preferences-system-time-symbolic', anlat: 'Seçtiğin şehirlerde saat kaç?', kur: saatKur, ayar: () => [
        {k: 'sehir', ad: cev('Şehirler'), coklu: SEHIRLER.map(([k, a]) => [k, cev(a)]), ilk: ['Europe/Istanbul', 'Europe/London', 'America/New_York']},
        {k: 'saniye', ad: cev('Saniyeyi göster'), ilk: false}]},
    telefon: {ad: 'Telefon', simge: 'phone-symbolic', anlat: 'Telefonunun pili, dosya ve pano gönderme.', kur: telefonKur},
    zaman: {ad: 'Zamanlayıcı', simge: 'alarm-symbolic', anlat: 'Süre dolunca bildirim gelir.', kur: zamanKur},
    hesap: {ad: 'Hesap makinesi', simge: 'accessories-calculator-symbolic', anlat: 'Hızlı hesaplar için.', kur: hesapKur},
    foto: {ad: 'Fotoğraflar', simge: 'image-x-generic-symbolic', anlat: 'Resimler klasöründeki fotoğrafların.', kur: fotoKur, cok: true, ayar: () => [
        {k: 'klasor', ad: cev('Klasör'), sec: resimKlasorleri(), ilk: ''}]},
    dosyalar: {ad: 'Son dosyalar', simge: 'document-open-recent-symbolic', anlat: 'En son açtığın dosyalar.', kur: dosyaKur, ayar: () => [
        {k: 'sayi', ad: cev('Dosya sayısı'), sec: [[3, '3'], [5, '5'], [8, '8'], [12, '12']], ilk: 5}]},
};
