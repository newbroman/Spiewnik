// ---- Bundled sample song ----------------------------------------------------
// "Bóg się rodzi" — words by Franciszek Karpiński (1746–1825), first printed in
// 1792 in his "Pieśni nabożne"; sung to a traditional polonaise melody. The
// author died two centuries ago, so the text is in the public domain
// everywhere. The English is our own line-by-line study translation (literal
// rather than singable), written for Śpiewnik.
//
// Shape matches fromRow() in util.js, plus `demo: true` for the read-only demo.

const PL = `Bóg się rodzi, moc truchleje,
Pan niebiosów obnażony!
Ogień krzepnie, blask ciemnieje,
Ma granice Nieskończony.
Wzgardzony, okryty chwałą,
Śmiertelny Król nad wiekami!
A Słowo Ciałem się stało
I mieszkało między nami.

Cóż masz, niebo, nad ziemiany?
Bóg porzucił szczęście swoje,
Wszedł między lud ukochany,
Dzieląc z nim trudy i znoje.
Niemało cierpiał, niemało,
Żeśmy byli winni sami.
A Słowo Ciałem się stało
I mieszkało między nami.

W nędznej szopie urodzony,
Żłób mu za kolebkę dano!
Cóż jest, czym był otoczony?
Bydło, pasterze i siano.
Ubodzy, was to spotkało,
Witać Go przed bogaczami!
A Słowo Ciałem się stało
I mieszkało między nami.

Potem i króle widziani
Cisną się między prostotą,
Niosąc dary Panu w dani:
Mirrę, kadzidło i złoto.
Bóstwo to razem zmieszało
Z wieśniaczymi ofiarami.
A Słowo Ciałem się stało
I mieszkało między nami.

Podnieś rękę, Boże Dziecię!
Błogosław Ojczyznę miłą,
W dobrych radach, w dobrym bycie
Wspieraj jej siłę swą siłą.
Dom nasz i majętność całą,
I wszystkie wioski z miastami!
A Słowo Ciałem się stało
I mieszkało między nami.`;

const EN = `God is born, and power trembles,
The Lord of the heavens laid bare!
Fire freezes, brightness darkens,
The Infinite has limits.
Scorned, and clothed in glory,
A mortal King over the ages!
And the Word was made flesh
And dwelt among us.

What have you, heaven, over the people of the earth?
God has left his happiness behind,
He came among his beloved people,
Sharing their hardships and toil.
He suffered much, so much,
Though we alone were to blame.
And the Word was made flesh
And dwelt among us.

Born in a wretched shed,
He was given a manger for a cradle!
And what was he surrounded by?
Cattle, shepherds and hay.
You poor ones, it fell to you
To greet him before the rich!
And the Word was made flesh
And dwelt among us.

Then kings, too, were seen
Pressing in among the simple folk,
Bringing the Lord gifts as tribute:
Myrrh, frankincense and gold.
The Godhead mixed these all together
With the country people's offerings.
And the Word was made flesh
And dwelt among us.

Raise your hand, divine Child!
Bless our dear homeland,
With good counsel and good living
Support her strength with your strength.
Our home and all we own,
And all the villages and towns!
And the Word was made flesh
And dwelt among us.`;

export const DEMO_ID = "demo-bog-sie-rodzi";

export const DEMO_SONG = Object.freeze({
  id: DEMO_ID,
  demo: true,
  language: "Polish",
  artist: "Franciszek Karpiński",
  title: "Bóg się rodzi",
  titleEn: "God Is Born",
  album: "Kolędy",
  albumEn: "Polish Christmas carols",
  pl: PL,
  en: EN,
  // "none" tells the Reader not to look up a player (the lookups need sign-in).
  youtubeId: "none",
  spotifyId: "none",
  position: 0,
});

// The same for the other languages: our own literal study translation of the first verse and the refrain, so that a tapped line
// and "Five minutes today" have something to show at once. Auto-translate does the rest.
const FIRST = {
  // title, then the first verse line by line; its last two lines are the refrain of every verse
  Spanish: ["Dios nace", "Dios nace, el poder tiembla,", "¡el Señor de los cielos, desnudo!", "El fuego se hiela, el resplandor se apaga,", "el Infinito tiene límites.", "Despreciado, cubierto de gloria,", "¡Rey mortal por encima de los siglos!", "Y el Verbo se hizo carne", "y habitó entre nosotros."],
  French: ["Dieu naît", "Dieu naît, la puissance tremble,", "le Seigneur des cieux mis à nu !", "Le feu se fige, l’éclat s’assombrit,", "l’Infini a des limites.", "Méprisé, couvert de gloire,", "Roi mortel au-dessus des siècles !", "Et le Verbe s’est fait chair", "et il a habité parmi nous."],
  German: ["Gott wird geboren", "Gott wird geboren, die Macht erzittert,", "der Herr der Himmel entblößt!", "Das Feuer erstarrt, der Glanz wird dunkel,", "der Unendliche hat Grenzen.", "Verachtet, mit Herrlichkeit bedeckt,", "ein sterblicher König über den Zeiten!", "Und das Wort ist Fleisch geworden", "und hat unter uns gewohnt."],
  Italian: ["Dio nasce", "Dio nasce, la potenza trema,", "il Signore dei cieli spogliato!", "Il fuoco si gela, lo splendore si oscura,", "l’Infinito ha dei confini.", "Disprezzato, coperto di gloria,", "Re mortale al di sopra dei secoli!", "E il Verbo si è fatto carne", "e ha abitato in mezzo a noi."],
  Portuguese: ["Deus nasce", "Deus nasce, o poder treme,", "o Senhor dos céus despido!", "O fogo gela, o brilho escurece,", "o Infinito tem limites.", "Desprezado, coberto de glória,", "Rei mortal acima dos séculos!", "E o Verbo fez-se carne", "e habitou entre nós."],
  Dutch: ["God wordt geboren", "God wordt geboren, de macht beeft,", "de Heer van de hemelen ontbloot!", "Het vuur verstijft, de glans wordt donker,", "de Oneindige heeft grenzen.", "Veracht, met glorie bekleed,", "een sterfelijke Koning boven de eeuwen!", "En het Woord is vlees geworden", "en heeft onder ons gewoond."],
  Russian: ["Бог рождается", "Бог рождается, сила трепещет,", "Господь небес обнажён!", "Огонь застывает, сияние меркнет,", "Бесконечный имеет пределы.", "Презираемый, покрытый славой,", "смертный Царь над веками!", "И Слово стало плотью", "и обитало среди нас."],
  Ukrainian: ["Бог народжується", "Бог народжується, сила тремтить,", "Господь небес оголений!", "Вогонь застигає, сяйво темніє,", "Безконечний має межі.", "Зневажений, вкритий славою,", "смертний Цар над віками!", "І Слово стало тілом", "і жило між нами."],
  Czech: ["Bůh se rodí", "Bůh se rodí, moc se chvěje,", "Pán nebes obnažený!", "Oheň tuhne, jas temní,", "Nekonečný má hranice.", "Opovržený, pokrytý slávou,", "smrtelný Král nad věky!", "A Slovo se stalo tělem", "a přebývalo mezi námi."],
  Swedish: ["Gud föds", "Gud föds, makten bävar,", "himlarnas Herre blottad!", "Elden stelnar, glansen mörknar,", "den Oändlige har gränser.", "Föraktad, höljd i ära,", "en dödlig Kung över tidsåldrarna!", "Och Ordet blev kött", "och bodde bland oss."],
  Norwegian: ["Gud blir født", "Gud blir født, makten skjelver,", "himlenes Herre blottet!", "Ilden stivner, glansen mørkner,", "den Uendelige har grenser.", "Foraktet, kledd i herlighet,", "en dødelig Konge over tidene!", "Og Ordet ble kjød", "og bodde blant oss."],
  Danish: ["Gud fødes", "Gud fødes, magten skælver,", "himlenes Herre blottet!", "Ilden stivner, glansen mørkner,", "den Uendelige har grænser.", "Foragtet, klædt i herlighed,", "en dødelig Konge over tiderne!", "Og Ordet blev kød", "og boede iblandt os."],
  Finnish: ["Jumala syntyy", "Jumala syntyy, mahti vapisee,", "taivaiden Herra paljaana!", "Tuli jähmettyy, loiste pimenee,", "Äärettömällä on rajat.", "Halveksittu, kunnian peittämä,", "kuolevainen Kuningas yli aikojen!", "Ja Sana tuli lihaksi", "ja asui meidän keskellämme."],
  Greek: ["Ο Θεός γεννιέται", "Ο Θεός γεννιέται, η δύναμη τρέμει,", "ο Κύριος των ουρανών γυμνός!", "Η φωτιά παγώνει, η λάμψη σκοτεινιάζει,", "ο Άπειρος έχει όρια.", "Περιφρονημένος, σκεπασμένος με δόξα,", "θνητός Βασιλιάς πάνω από τους αιώνες!", "Και ο Λόγος έγινε σάρκα", "και κατοίκησε ανάμεσά μας."],
  Turkish: ["Tanrı doğuyor", "Tanrı doğuyor, güç titriyor,", "göklerin Rabbi çıplak!", "Ateş donuyor, parıltı kararıyor,", "Sonsuz Olan’ın sınırları var.", "Hor görülmüş, yücelikle örtülmüş,", "çağların üstünde ölümlü bir Kral!", "Ve Söz insan oldu", "ve aramızda yaşadı."],
  Japanese: ["神が生まれる", "神が生まれ、力はおののく。", "天の主があらわな姿に。", "火は凍り、輝きは暗くなり、", "無限の方に限りがある。", "さげすまれ、栄光に包まれた、", "世々を超える、死すべき王。", "ことばは肉となり、", "私たちの間に住まわれた。"],
  Korean: ["하느님이 태어나신다", "하느님이 태어나시니 권세가 떨고,", "하늘의 주님이 벌거벗으셨네!", "불은 얼어붙고 광채는 어두워지며,", "무한하신 분께 한계가 있네.", "멸시받고 영광에 싸이신,", "모든 시대 위에 계신 죽을 운명의 왕!", "말씀이 사람이 되시어", "우리 가운데 사셨네."],
  Chinese: ["上帝降生", "上帝降生，权势战栗，", "诸天之主赤身显露！", "火焰凝结，光辉暗淡，", "无限者有了界限。", "受人轻视，披戴荣耀，", "超越世代的必死之王！", "道成了肉身，", "住在我们中间。"],
};
const REFRAIN = PL.split("\n").slice(6, 8);
function inLanguage(lang) {
  const f = FIRST[lang];
  if (!f) return { title: DEMO_SONG.titleEn, text: EN }; // English; for Polish, its own language, the English too
  return { title: f[0], text: PL.split("\n").map((l, i) => (i < 8 ? f[i + 1] : l === REFRAIN[0] ? f[7] : l === REFRAIN[1] ? f[8] : "")).join("\n") };
}

// Row to insert when someone adds the sample to their own library.
export function demoSongRow(targetLang, position) {
  return {
    language: DEMO_SONG.language, artist: DEMO_SONG.artist, title: DEMO_SONG.title,
    album: DEMO_SONG.album,
    title_en: inLanguage(targetLang).title,
    album_en: targetLang === "English" ? DEMO_SONG.albumEn : "",
    pl: DEMO_SONG.pl, en: inLanguage(targetLang).text,
    position,
  };
}
