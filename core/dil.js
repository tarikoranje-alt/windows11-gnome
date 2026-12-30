// Yazıların dili. Koddaki Türkçe yazı anahtardır, karşılığı dil.txt'den okunur.
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const DOSYA = GLib.build_filenamev([GLib.get_user_config_dir(), 'win11', 'dil']);
const VARSAYILAN = 'sistem';      // seçilmemişse bilgisayarın dili
const SIRA = ['tr', 'en', 'de', 'nl', 'fr', 'es', 'pt'];
export const DILLER = [['en', 'English'], ['tr', 'Türkçe'], ['de', 'Deutsch'], ['nl', 'Nederlands'],
    ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português']];

const oku = y => new TextDecoder().decode(GLib.file_get_contents(y)[1]);
export const dil = {kod: 'tr', degisti: null};
let sozluk = new Map();

function sistem() {
    for (const l of GLib.get_language_names()) {
        const k = l.slice(0, 2).toLowerCase();
        if (SIRA.includes(k))
            return k;
    }
    return 'en';
}

export function dilYukle() {
    let k = '';
    try {
        k = oku(DOSYA).trim();
    } catch {}
    if (!SIRA.includes(k))
        k = VARSAYILAN === 'sistem' ? sistem() : VARSAYILAN;
    dil.kod = k;
    sozluk = new Map();
    const i = SIRA.indexOf(k);
    if (!i)
        return;
    try {
        for (const s of oku(GLib.build_filenamev([HERE, 'dil.txt'])).split('\n')) {
            const p = s.split('|');
            if (p.length === SIRA.length && !s.startsWith('#'))
                sozluk.set(p[0], p[i]);
        }
    } catch (e) {
        logError(e, 'Windows11: dil');
    }
}

export function dilSec(k) {
    GLib.mkdir_with_parents(GLib.path_get_dirname(DOSYA), 0o755);
    GLib.file_set_contents(DOSYA, k);
    dilYukle();
    dil.degisti?.();
}

// {0}, {1}… yerine verilen değerler
export const cev = (yazi, ...d) => (sozluk.get(yazi) ?? yazi).replace(/\{(\d)\}/g, (m, n) => `${d[n] ?? m}`);

export const yuzde = n => new Intl.NumberFormat(dil.kod, {style: 'percent', maximumFractionDigits: 0}).format(n / 100);
export const ondalik = n => new Intl.NumberFormat(dil.kod, {minimumFractionDigits: 1, maximumFractionDigits: 1}).format(n);
export const uzunTarih = d => new Intl.DateTimeFormat(dil.kod, {weekday: 'long', day: 'numeric', month: 'long'}).format(d);
// sayılı kısa tarih: 30.12.2026, 12/30/2026, 30-12-2026 …
export const kisaTarih = (d, dar = false) => new Intl.DateTimeFormat(dil.kod === 'en' ? undefined : dil.kod,
    {day: '2-digit', month: '2-digit', ...dar ? {} : {year: 'numeric'}}).format(d);

// Saat biçimi: kullanıcı GNOME'da 12 ya da 24 saati kendisi seçtiyse o. Seçmediyse İngilizcede bilgisayarınki,
// öteki dillerde 24 saat (İngilizce kurulu bir bilgisayarda Türkçe seçen "03:05 PM" görmesin).
const iface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
// dar: yandaki çubuğa AM/PM sığmaz
export function saatYaz(d, sn = false, dar = false) {
    const oniki = iface.get_string('clock-format') === '12h' && (dil.kod === 'en' || iface.get_user_value('clock-format') !== null);
    if (!oniki)
        return d.format(sn ? '%H:%M:%S' : '%H:%M');
    // bazı dillerde (Almanca, Fransızca…) sistemin öğleden önce/sonra kısaltması boştur
    return d.format(`%-I:%M${sn ? ':%S' : ''}`) + (dar ? '' : ` ${d.format('%p') || (d.get_hour() < 12 ? 'AM' : 'PM')}`);
}

dilYukle();
