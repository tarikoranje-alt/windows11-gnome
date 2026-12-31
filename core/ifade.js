// Emoji panelinin öteki sekmeleri: kaomoji listesi ve GIF araması.
// GIF'ler Wikimedia Commons'tan gelir (özgür lisanslı, üyeliksiz); yalnızca kullanıcı arayınca bağlanılır.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

export const KAOMOJI = [
    ['Mutlu', ['(•‿•)', '(◕‿◕)', '(＾▽＾)', '(≧▽≦)', '(´▽`)', '(づ｡◕‿‿◕｡)づ', '＼(＾O＾)／', '(๑˃ᴗ˂)ﻭ', 'ヽ(•‿•)ノ', '(✿◠‿◠)', '( ˘ ³˘)♥', '(｡♥‿♥｡)']],
    ['Üzgün', ['(╥﹏╥)', '(ಥ_ಥ)', '(；＿；)', '(っ˘̩╭╮˘̩)っ', '(´•︵•`)', '(T_T)', '(｡•́︿•̀｡)', '(个_个)', '(︶︹︶)']],
    ['Kızgın', ['(╯°□°)╯︵ ┻━┻', '(ಠ_ಠ)', '(¬_¬)', '(｀皿´)', '(ノಠ益ಠ)ノ', '(눈_눈)', '(>_<)', '(҂◡_◡)', '┬─┬ノ( º _ ºノ)']],
    ['Şaşkın', ['(⊙_⊙)', '(°o°)', '(O_O)', '( ͡° ͜ʖ ͡°)', '¯\\_(ツ)_/¯', '(・_・ヾ', '(＠_＠)', '(゜-゜)', 'Σ(°△°|||)']],
    ['Hayvanlar', ['ʕ•ᴥ•ʔ', '(=^･ω･^=)', '(•ㅅ•)', '^..^', '<コ:彡', '>°))))彡', '(・⊝・)', 'U・ᴥ・U', '(\\_/)']],
];

const DIR = () => GLib.build_filenamev([GLib.get_user_cache_dir(), 'win11', 'gif']);

let oturum = null;
function indir(url, iptal, ok, hata) {
    oturum ??= new Soup.Session({user_agent: 'gnome-shell', timeout: 20});
    const m = Soup.Message.new('GET', url);
    oturum.send_and_read_async(m, GLib.PRIORITY_DEFAULT, iptal, (o, r) => {
        try {
            const b = o.send_and_read_finish(r);
            if (m.get_status() !== Soup.Status.OK)
                throw new Error(`HTTP ${m.get_status()}`);
            ok(b);
        } catch (e) {
            if (!iptal.is_cancelled())
                hata(e);
        }
    });
}

// Commons'taki dosyanın küçük resmi: …/commons/7/78/Ad.gif → …/commons/thumb/7/78/Ad.gif/250px-Ad.gif
const kucuk = url => url.replace(/^(.*\/commons)\/(.\/..\/([^/]+))$/, '$1/thumb/$2/250px-$3');

// arama yanıtı → [[ad, url, bayt]]
const KAYNAK = [
    [q => ['https://commons.wikimedia.org/w/api.php', {action: 'query', format: 'json', generator: 'search', gsrnamespace: 6, gsrlimit: 18,
        gsrsearch: `${q} filemime:image/gif`, prop: 'imageinfo', iiprop: 'url|size'}],
    d => Object.values(d.query?.pages ?? {}).sort((x, y) => x.index - y.index).map(p => [p.title, p.imageinfo?.[0].url, p.imageinfo?.[0].size])],
    // Commons'ın araması sık sık "meşgul" der. Openverse aynı dosyaları arar ama günde birkaç aramaya izin verir: yalnız yedek
    [q => ['https://api.openverse.org/v1/images/', {q, extension: 'gif', source: 'wikimedia', page_size: 18}],
        d => d.results.map(x => [x.title, x.url, x.filesize])],
];

// ekle({ad, resim, al(ok, hata)}) her sonuç için, bitti(hata) sonunda; dönen işlev aramayı durdurur
export function gifAra(aranan, ekle, bitti) {
    const iptal = new Gio.Cancellable();
    const listele = l => {
        l = l.filter(([, url, boy]) => url?.startsWith('https://upload.wikimedia.org/') && !(boy > 8 << 20));
        let kalan = l.length;
        const say = () => --kalan || bitti(null);
        if (!kalan)
            bitti(null);
        for (const [baslik, url] of l) {
            const ad = baslik.replace(/^File:|\.gif$/gi, '');
            indir(kucuk(url), iptal, k => {
                ekle({ad, resim: Gio.BytesIcon.new(k), al: (ok, hata) => indir(url, iptal, g => {
                    const yol = GLib.build_filenamev([DIR(), `${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, url, -1).slice(0, 16)}.gif`]);
                    GLib.mkdir_with_parents(DIR(), 0o700);
                    GLib.file_set_contents(yol, g.toArray());
                    ok(GLib.filename_to_uri(yol, null));
                }, hata)});
                say();
            }, say);
        }
    };
    const ara = i => {
        const [soru, oku] = KAYNAK[i], [adres, p] = soru(aranan);
        const olmadi = e => (KAYNAK[i + 1] ? ara(i + 1) : bitti(e));
        indir(`${adres}?${Object.entries(p).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`, iptal, b => {
            const d = JSON.parse(new TextDecoder().decode(b.toArray()));
            if (d.error)
                olmadi(new Error(d.error.info));
            else
                listele(oku(d));
        }, olmadi);
    };
    ara(0);
    return () => iptal.cancel();
}
