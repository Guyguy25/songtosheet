// Blog Tablurio : hub /apprendre (FR) et /en/learn (EN) + articles.
// Ajouter un article : une entrée dans ARTICLES (fr + en), puis `node dev/build-seo-pages.mjs`.

const tab = lines => `<pre class="sp-tab" aria-label="Tablature">${lines.join('\n')}</pre>`;

export const HUBS = {
  fr: {
    path: 'apprendre', alt: 'en/learn', nav: 'Apprendre',
    title: 'Apprendre la musique : guides guitare, piano et solfège | Tablurio',
    description: 'Guides pratiques pour lire une tablature, une partition et apprendre tes morceaux préférés à la guitare ou au piano. Par Tablurio.',
    kicker: '📚 Apprendre', h1: 'Apprends à lire <em>et à jouer</em> tes morceaux.',
    lead: 'Des guides clairs pour lire une tablature ou une partition, et passer plus vite du morceau que tu écoutes au morceau que tu joues.',
    listTitle: 'Les guides', readLabel: 'Lire le guide →', minutes: 'min de lecture',
    soonTitle: 'Bientôt', soon: ['Partition piano à partir d’une vidéo YouTube'],
  },
  en: {
    path: 'en/learn', alt: 'apprendre', nav: 'Learn',
    title: 'Learn music: guitar, piano and music reading guides | Tablurio',
    description: 'Practical guides to read guitar tabs and sheet music, and learn your favourite songs on guitar or piano. By Tablurio.',
    kicker: '📚 Learn', h1: 'Learn to read <em>and play</em> your songs.',
    lead: 'Clear guides to read tabs and sheet music, and get from the song you listen to, to the song you play, faster.',
    listTitle: 'Guides', readLabel: 'Read the guide →', minutes: 'min read',
    soonTitle: 'Coming soon', soon: ['Piano sheet music from a YouTube video'],
  },
};

export const ARTICLES = [
  {
    id: 'lire-tablature',
    tools: ['tablature-guitare'],
    date: '2026-11-23',
    minutes: 8,
    fr: {
      slug: 'lire-une-tablature-guitare',
      title: 'Comment lire une tablature guitare : le guide complet pour débutants | Tablurio',
      description: 'Apprends à lire une tablature guitare en 10 minutes : les 6 lignes, les chiffres, les accords, les symboles (h, p, /, b, x, PM) et le rythme, avec des exemples.',
      nav: 'Lire une tablature guitare',
      h1: 'Comment lire une <em>tablature guitare</em>',
      lead: 'Les 6 lignes, les chiffres, les accords, les symboles et le rythme : tout ce qu’il faut pour lire une tab et jouer ton premier morceau, même sans connaître le solfège.',
      teaser: 'Les 6 lignes, les chiffres, les accords et tous les symboles, expliqués simplement avec des exemples.',
      toc: 'Au sommaire',
      body: [
        ['C’est quoi, une tablature ?', `<p>La <strong>tablature</strong> (ou « tab ») est une façon d’écrire la musique pensée pour les instruments à cordes. Au lieu de te dire <em>quelle note</em> jouer, comme une partition, elle te dit <strong>où poser tes doigts</strong> : sur quelle corde et sur quelle case.</p>
<p>C’est pour ça qu’elle est si populaire chez les guitaristes autodidactes : pas besoin de savoir lire le solfège pour s’en servir. En quelques minutes, tu peux jouer un riff que tu aurais mis des heures à retrouver à l’oreille.</p>`],
        ['Les 6 lignes = les 6 cordes', `<p>Une tablature de guitare a <strong>6 lignes horizontales</strong>, une par corde. Le piège classique : elles sont dans l’ordre <strong>inverse</strong> de ce que tu vois en regardant ta guitare.</p>
<ul><li>La ligne du <strong>haut</strong> = la corde la plus <strong>fine</strong>, le mi aigu (e).</li>
<li>La ligne du <strong>bas</strong> = la corde la plus <strong>grosse</strong>, le mi grave (E).</li></ul>
<p>Pense-y comme à la hauteur du son : en haut les notes aiguës, en bas les notes graves. En accordage standard, de haut en bas :</p>
${tab(['e|-----------', 'B|-----------', 'G|-----------', 'D|-----------', 'A|-----------', 'E|-----------'])}
<p>Les lettres à gauche rappellent le nom de chaque corde : mi, si, sol, ré, la, mi.</p>`],
        ['Les chiffres = les cases', `<p>Chaque <strong>chiffre</strong> posé sur une ligne indique la <strong>case</strong> à appuyer sur cette corde :</p>
<ul><li><strong>0</strong> : corde à vide, tu la joues sans appuyer sur aucune case.</li>
<li><strong>3</strong> : tu appuies sur la 3e case.</li>
<li><strong>12</strong> : la 12e case (c’est bien un seul nombre, pas 1 puis 2).</li>
<li><strong>x</strong> : note étouffée, un son percussif sans hauteur.</li></ul>
<p>Exemple : la ligne ci-dessous te demande de jouer la corde de la (A) à vide, puis à la 2e case, puis à la 3e.</p>
${tab(['e|-----------', 'B|-----------', 'G|-----------', 'D|-----------', 'A|--0--2--3--', 'E|-----------'])}`],
        ['Lire de gauche à droite : notes seules et accords', `<p>Une tablature se lit <strong>de gauche à droite</strong>, comme un texte. Deux règles suffisent :</p>
<ul><li>Des chiffres <strong>décalés</strong> se jouent <strong>l’un après l’autre</strong> (une mélodie, un riff, un arpège).</li>
<li>Des chiffres <strong>alignés verticalement</strong> se jouent <strong>en même temps</strong> : c’est un accord.</li></ul>
<p>Voici l’accord de <strong>do majeur</strong> (C), d’abord gratté d’un coup, puis joué note par note en arpège :</p>
${tab(['e|--0-----------0--', 'B|--1---------1----', 'G|--0-------0------', 'D|--2-----2--------', 'A|--3---3----------', 'E|--x--------------'])}
<p>Le <strong>x</strong> sur la corde de mi grave signifie qu’on ne la joue pas, ou qu’on l’étouffe.</p>`],
        ['Les symboles à connaître', `<p>Les tabs ajoutent des lettres et des signes pour les techniques de jeu. Les plus courants :</p>
<ul><li><strong>h</strong> (hammer-on) : <code>5h7</code>, tu joues la case 5 puis tu « frappes » la case 7 avec un autre doigt, sans regratter.</li>
<li><strong>p</strong> (pull-off) : <code>7p5</code>, l’inverse : tu retires le doigt de la case 7 pour faire sonner la case 5.</li>
<li><strong>/</strong> et <strong>\\</strong> (slide) : <code>5/7</code>, tu fais glisser le doigt de la case 5 jusqu’à la 7 sans le lever.</li>
<li><strong>b</strong> (bend) : <code>7b9</code>, tu tires la corde pour monter le son de la case 7 jusqu’à celui de la 9.</li>
<li><strong>~</strong> (vibrato) : tu fais onduler la note.</li>
<li><strong>PM</strong> (palm mute) : tu poses la tranche de la main sur les cordes près du chevalet pour un son étouffé.</li>
<li><strong>&lt;12&gt;</strong> : harmonique naturelle, tu effleures la corde au-dessus de la 12e frette sans appuyer.</li></ul>
<p>Pas de panique : tu n’en as pas besoin pour débuter. Apprends-les quand tu les croises dans un morceau.</p>`],
        ['Et le rythme ?', `<p>C’est la grande limite de la tablature : un espacement ne dit pas exactement <strong>combien de temps</strong> tenir une note. Les tabs écrites à la main sur Internet indiquent rarement le rythme précis.</p>
<p>Trois solutions :</p>
<ul><li><strong>Écouter le morceau</strong> en suivant la tab, pour caler le rythme à l’oreille.</li>
<li>Utiliser une tab <strong>avec rythme</strong> (au format Guitar Pro ou MusicXML), qui affiche aussi les durées.</li>
<li>Utiliser une tab <strong>synchronisée avec l’audio</strong> : sur Tablurio, la tablature générée se lit pendant que le morceau joue, et tu peux ralentir la lecture.</li></ul>`],
        ['Accordages et capodastre', `<p>La plupart des tabs sont écrites en <strong>accordage standard</strong> (mi la ré sol si mi). Si un morceau utilise un autre accordage, il est indiqué en haut de la tab, par exemple « Drop D » (le mi grave descendu en ré).</p>
<p>Si la tab mentionne un <strong>capo</strong> (par exemple « capo 2 »), les chiffres sont écrits <strong>par rapport au capodastre</strong> : un 0 désigne la case du capo, pas la corde à vide.</p>`],
        ['Les erreurs de débutant', `<ul><li><strong>Inverser les cordes</strong> : la ligne du haut est la corde la plus fine, pas la plus grosse.</li>
<li><strong>Lire « 12 » comme 1 puis 2</strong> : un nombre à deux chiffres est une seule case.</li>
<li><strong>Jouer trop vite</strong> : commence lentement, avec la bonne position, puis accélère.</li>
<li><strong>Ignorer l’écoute</strong> : la tab te dit où jouer, le morceau te dit comment le jouer.</li></ul>`],
        ['Passer à la pratique', `<p>Le meilleur moyen de progresser, c’est de lire des tabs <strong>de morceaux que tu aimes</strong>. Si la tab que tu cherches n’existe pas, tu peux la générer : colle un lien YouTube, Spotify ou Deezer dans le <a href="/tablature-guitare">générateur de tablature guitare</a> de Tablurio et tu obtiens la tab du morceau, avec la lecture audio synchronisée.</p>
<p>Dans les tabs générées par Tablurio, les chiffres alignés se jouent ensemble, les chiffres décalés un par un, <strong>sl.</strong> indique un slide et <strong>P</strong> un pull-off.</p>`],
      ],
      faq: [
        ['Faut-il connaître le solfège pour lire une tablature ?', 'Non. La tablature indique la corde et la case à jouer : c’est justement ce qui la rend accessible sans solfège. Le rythme, lui, s’apprend surtout à l’oreille.'],
        ['Dans une tablature, quelle ligne est la corde de mi grave ?', 'La ligne du bas. La ligne du haut est la corde la plus fine, le mi aigu.'],
        ['Que veut dire 0 dans une tab ?', 'La corde est jouée à vide, sans appuyer sur aucune case.'],
        ['Comment obtenir la tablature d’un morceau introuvable ?', 'Tu peux la générer avec un outil comme Tablurio : colle le lien YouTube, Spotify ou Deezer du morceau, choisis la guitare et la tablature, et récupère la tab.'],
      ],
      ctaTitle: 'La tab de ton morceau préféré, en une minute', ctaText: 'Colle un lien et récupère la tablature. 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Générer une tablature ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'how-to-read-guitar-tabs',
      title: 'How to read guitar tabs: the complete beginner’s guide | Tablurio',
      description: 'Learn to read guitar tabs in 10 minutes: the 6 lines, the numbers, chords, symbols (h, p, /, b, x, PM) and rhythm, with examples.',
      nav: 'How to read guitar tabs',
      h1: 'How to read <em>guitar tabs</em>',
      lead: 'The 6 lines, the numbers, chords, symbols and rhythm: everything you need to read a tab and play your first song, even if you can’t read music.',
      teaser: 'The 6 lines, the numbers, chords and every symbol, explained simply with examples.',
      toc: 'Contents',
      body: [
        ['What is a tab?', `<p><strong>Tablature</strong> (or “tab”) is a way of writing music designed for string instruments. Instead of telling you <em>which note</em> to play, like sheet music, it tells you <strong>where to put your fingers</strong>: which string and which fret.</p>
<p>That’s why self-taught guitarists love it: you don’t need to read music to use it. In a few minutes, you can play a riff that would have taken hours to work out by ear.</p>`],
        ['6 lines = 6 strings', `<p>A guitar tab has <strong>6 horizontal lines</strong>, one per string. The classic trap: they’re in the <strong>opposite</strong> order to what you see when you look down at your guitar.</p>
<ul><li>The <strong>top</strong> line = the <strong>thinnest</strong> string, high E (e).</li>
<li>The <strong>bottom</strong> line = the <strong>thickest</strong> string, low E (E).</li></ul>
<p>Think of pitch: high notes at the top, low notes at the bottom. In standard tuning, from top to bottom:</p>
${tab(['e|-----------', 'B|-----------', 'G|-----------', 'D|-----------', 'A|-----------', 'E|-----------'])}`],
        ['Numbers = frets', `<p>Each <strong>number</strong> on a line tells you which <strong>fret</strong> to press on that string:</p>
<ul><li><strong>0</strong>: open string, played without pressing any fret.</li>
<li><strong>3</strong>: press the 3rd fret.</li>
<li><strong>12</strong>: the 12th fret (one number, not 1 then 2).</li>
<li><strong>x</strong>: muted note, a percussive sound with no pitch.</li></ul>
<p>Example: play the open A string, then the 2nd fret, then the 3rd.</p>
${tab(['e|-----------', 'B|-----------', 'G|-----------', 'D|-----------', 'A|--0--2--3--', 'E|-----------'])}`],
        ['Reading left to right: single notes and chords', `<p>A tab reads <strong>left to right</strong>, like text. Two rules are enough:</p>
<ul><li><strong>Staggered</strong> numbers are played <strong>one after another</strong> (a melody, a riff, an arpeggio).</li>
<li>Numbers <strong>stacked vertically</strong> are played <strong>together</strong>: that’s a chord.</li></ul>
<p>Here is a <strong>C major</strong> chord, first strummed, then played note by note as an arpeggio:</p>
${tab(['e|--0-----------0--', 'B|--1---------1----', 'G|--0-------0------', 'D|--2-----2--------', 'A|--3---3----------', 'E|--x--------------'])}
<p>The <strong>x</strong> on the low E string means you don’t play it, or you mute it.</p>`],
        ['Symbols to know', `<p>Tabs add letters and signs for playing techniques. The most common:</p>
<ul><li><strong>h</strong> (hammer-on): <code>5h7</code>, play fret 5 then “hammer” fret 7 with another finger, without picking again.</li>
<li><strong>p</strong> (pull-off): <code>7p5</code>, the reverse: pull your finger off fret 7 to sound fret 5.</li>
<li><strong>/</strong> and <strong>\\</strong> (slide): <code>5/7</code>, slide your finger from fret 5 to 7 without lifting it.</li>
<li><strong>b</strong> (bend): <code>7b9</code>, push the string to raise fret 7’s pitch up to fret 9’s.</li>
<li><strong>~</strong> (vibrato): make the note waver.</li>
<li><strong>PM</strong> (palm mute): rest the edge of your hand on the strings near the bridge for a muted sound.</li>
<li><strong>&lt;12&gt;</strong>: natural harmonic, lightly touch the string above the 12th fret without pressing.</li></ul>
<p>Don’t worry: you don’t need them to start. Learn them when you meet them in a song.</p>`],
        ['What about rhythm?', `<p>That’s the big limit of tabs: spacing doesn’t tell you exactly <strong>how long</strong> to hold a note. Hand-written tabs online rarely show precise rhythm.</p>
<ul><li><strong>Listen to the song</strong> while following the tab, to get the rhythm by ear.</li>
<li>Use a tab <strong>with rhythm</strong> (Guitar Pro or MusicXML), which also shows durations.</li>
<li>Use a tab <strong>synced with the audio</strong>: on Tablurio, the generated tab plays along with the song, and you can slow it down.</li></ul>`],
        ['Tunings and capo', `<p>Most tabs are written in <strong>standard tuning</strong> (E A D G B E). If a song uses another tuning, it’s shown at the top of the tab, for example “Drop D” (low E tuned down to D).</p>
<p>If the tab mentions a <strong>capo</strong> (for example “capo 2”), the numbers are written <strong>relative to the capo</strong>: a 0 means the capo fret, not the open string.</p>`],
        ['Beginner mistakes', `<ul><li><strong>Flipping the strings</strong>: the top line is the thinnest string, not the thickest.</li>
<li><strong>Reading “12” as 1 then 2</strong>: a two-digit number is a single fret.</li>
<li><strong>Playing too fast</strong>: start slowly with the right position, then speed up.</li>
<li><strong>Not listening</strong>: the tab tells you where to play, the song tells you how.</li></ul>`],
        ['Time to practise', `<p>The best way to improve is to read tabs <strong>of songs you love</strong>. If the tab you want doesn’t exist, generate it: paste a YouTube, Spotify or Deezer link into Tablurio’s <a href="/en/guitar-tab-generator">guitar tab generator</a> and get the song’s tab, with synced audio playback.</p>
<p>In tabs generated by Tablurio, stacked numbers are played together, staggered numbers one by one, <strong>sl.</strong> means slide and <strong>P</strong> means pull-off.</p>`],
      ],
      faq: [
        ['Do I need to read music to read tabs?', 'No. A tab shows the string and fret to play, which is exactly what makes it accessible without music theory. Rhythm is mostly learned by ear.'],
        ['Which line is the low E string in a tab?', 'The bottom line. The top line is the thinnest string, high E.'],
        ['What does 0 mean in a tab?', 'The string is played open, without pressing any fret.'],
        ['How do I get the tab of a song I can’t find?', 'Generate it with a tool like Tablurio: paste the song’s YouTube, Spotify or Deezer link, pick guitar and tab, and get the tab.'],
      ],
      ctaTitle: 'Your favourite song’s tab, in about a minute', ctaText: 'Paste a link and get the tab. 3 free 30-second previews.', ctaBtn: 'Generate a tab ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'youtube-tablature',
    tools: ['tablature-guitare', 'youtube-en-partition'],
    date: '2026-11-24',
    updated: '2026-12-28',
    minutes: 6,
    fr: {
      slug: 'transformer-video-youtube-en-tablature',
      title: 'Transformer une chanson YouTube en tablature guitare (3 méthodes) | Tablurio',
      description: 'Trouver, relever ou générer la tablature guitare d’une vidéo YouTube : 3 méthodes, leurs limites et les étapes pour obtenir la tab en une minute.',
      nav: 'Chanson YouTube en tablature guitare',
      h1: 'Transformer une chanson YouTube en <em>tablature guitare</em>',
      lead: 'Tu as trouvé le morceau sur YouTube, mais pas la tab ? Trois façons de passer de la vidéo à la tablature, de la plus lente à la plus rapide.',
      teaser: 'Chercher la tab, la relever à l’oreille ou la générer : 3 méthodes et leurs limites.',
      toc: 'Au sommaire',
      body: [
        ['Le problème : la vidéo existe, la tab non', `<p>YouTube a presque tout : versions studio, lives, reprises acoustiques, morceaux introuvables ailleurs. Les tablatures, elles, n’existent souvent que pour les titres les plus connus, et elles sont de qualité très variable.</p>
<p>Il y a trois façons de passer d’une vidéo YouTube à une tablature guitare. Elles ne demandent ni le même temps, ni le même niveau.</p>`],
        ['Méthode 1 : chercher une tab existante', `<p>Tape le titre suivi de <strong>« tab »</strong> ou <strong>« tablature »</strong> dans un moteur de recherche. Pour un morceau connu, tu trouveras souvent une tab écrite par un autre guitariste.</p>
<ul><li><strong>Avantage</strong> : gratuit et immédiat.</li>
<li><strong>Limites</strong> : beaucoup de morceaux n’ont pas de tab, les versions live ou les reprises encore moins, et les tabs écrites à la main contiennent souvent des erreurs ou n’indiquent pas le rythme.</li></ul>`],
        ['Méthode 2 : relever le morceau à l’oreille', `<p>C’est la méthode des musiciens expérimentés : écouter, trouver chaque note sur le manche, puis l’écrire.</p>
<ul><li>Dans YouTube, clique sur ⚙️ puis <strong>Vitesse de lecture</strong> et passe à 0,75 ou 0,5 pour entendre chaque note.</li>
<li>Repère d’abord la <strong>tonalité</strong> et les accords, puis la mélodie ou le riff, phrase par phrase.</li>
<li>Note au fur et à mesure sur une grille de tab vierge.</li></ul>
<p><strong>Avantage</strong> : c’est un excellent exercice pour l’oreille. <strong>Limite</strong> : compter plusieurs heures pour un morceau entier quand on débute.</p>`],
        ['Méthode 3 : générer la tab avec l’IA', `<p>Des outils comme Tablurio écoutent l’audio de la vidéo, détectent les notes et le rythme, puis les écrivent en tablature. Concrètement :</p>
<ol><li><strong>Copie le lien</strong> de la vidéo YouTube (une vidéo classique ou un Short).</li>
<li><strong>Colle-le</strong> dans le <a href="/tablature-guitare">générateur de tablature guitare</a>.</li>
<li><strong>Choisis la guitare</strong>, puis la tablature (ou la partition si tu lis le solfège), et la partie du morceau à transcrire.</li>
<li><strong>Joue</strong> en suivant la tab pendant que le morceau défile, et ralentis si besoin.</li></ol>
<p>Ça prend en général entre trente secondes et une minute. Avec une offre payante, tu peux ensuite exporter la tab en PDF, MIDI ou MusicXML.</p>`],
        ['Quelles vidéos donnent les meilleures tabs ?', `<ul><li><strong>Un son propre</strong> : une version studio ou un bon live plutôt qu’un enregistrement au téléphone.</li>
<li><strong>Une guitare bien audible</strong> : guitare acoustique seule, riff en avant, intro en solo.</li>
<li><strong>10 minutes maximum</strong> : pour un morceau plus long, choisis le passage à travailler.</li></ul>
<p>Sur un arrangement très chargé (plusieurs guitares saturées, orchestre), certains passages devront être retouchés. C’est une transcription automatique : vérifie toujours le résultat à l’oreille.</p>`],
        ['Quelle méthode choisir ?', `<ul><li><strong>Morceau très connu</strong> : commence par chercher une tab existante.</li>
<li><strong>Tu veux travailler ton oreille</strong> : relève-le toi-même, en ralentissant la vidéo.</li>
<li><strong>Morceau rare, reprise, live, ou pas le temps</strong> : génère la tab, puis corrige les quelques passages qui le demandent.</li></ul>
<p>Le morceau n’est pas sur YouTube (une répétition, un live enregistré au téléphone, un MP3 acheté) ? Importe directement le fichier : voir <a href="/mp3-en-partition">MP3 en partition ou en tablature</a> (MP3, WAV, M4A ou FLAC).</p>
<p>Pas encore à l’aise avec les tabs ? Lis d’abord notre guide <a href="/apprendre/lire-une-tablature-guitare">pour lire une tablature guitare</a>.</p>`],
      ],
      faq: [
        ['Peut-on transformer n’importe quelle vidéo YouTube en tablature ?', 'Presque : les vidéos et les Shorts jusqu’à 10 minutes sont acceptés. Le résultat est meilleur quand la guitare est bien audible dans le mix.'],
        ['Est-ce gratuit ?', 'Tablurio offre 3 aperçus gratuits de 30 secondes. Les morceaux entiers et les exports sont inclus dans les offres (un morceau à 4,99 €, Starter ou Pro).'],
        ['La tab générée est-elle exacte ?', 'Elle trouve la grande majorité des notes, mais c’est une transcription automatique : un passage très chargé peut demander une retouche.'],
        ['Puis-je ouvrir la tab dans Guitar Pro ?', 'Oui, via l’export MusicXML, lisible par Guitar Pro et MuseScore.'],
      ],
      ctaTitle: 'Colle un lien YouTube, récupère la tab', ctaText: 'Essaie sur ton morceau : 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Générer une tablature ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'youtube-to-guitar-tabs',
      title: 'How to turn a YouTube song into guitar tabs (3 ways) | Tablurio',
      description: 'Find, transcribe by ear or generate the guitar tab of a YouTube video: 3 methods, their limits, and the steps to get the tab in about a minute.',
      nav: 'YouTube song to guitar tabs',
      h1: 'How to turn a YouTube song into <em>guitar tabs</em>',
      lead: 'Found the song on YouTube but not the tab? Three ways to get from the video to a guitar tab, from the slowest to the fastest.',
      teaser: 'Search for the tab, work it out by ear or generate it: 3 methods and their limits.',
      toc: 'Contents',
      body: [
        ['The problem: the video exists, the tab doesn’t', `<p>YouTube has almost everything: studio versions, live shows, acoustic covers, songs you won’t find anywhere else. Tabs, on the other hand, often only exist for the best-known songs, and their quality varies a lot.</p>
<p>There are three ways to go from a YouTube video to a guitar tab. They don’t take the same time or the same skill.</p>`],
        ['Method 1: search for an existing tab', `<p>Type the song title followed by <strong>“tab”</strong> or <strong>“chords”</strong> into a search engine. For a well-known song, you’ll often find a tab written by another guitarist.</p>
<ul><li><strong>Pros</strong>: free and instant.</li>
<li><strong>Cons</strong>: many songs have no tab, live versions and covers even less, and hand-written tabs often contain mistakes or leave out the rhythm.</li></ul>`],
        ['Method 2: work it out by ear', `<p>This is what experienced musicians do: listen, find each note on the fretboard, then write it down.</p>
<ul><li>On YouTube, click ⚙️ then <strong>Playback speed</strong> and choose 0.75 or 0.5 to hear every note.</li>
<li>Find the <strong>key</strong> and the chords first, then the melody or riff, phrase by phrase.</li>
<li>Write it down as you go on a blank tab grid, or in a tab maker.</li></ul>
<p><strong>Pro</strong>: it’s great ear training. <strong>Con</strong>: expect several hours for a whole song as a beginner.</p>`],
        ['Method 3: generate the tab with AI', `<p>Tools like Tablurio listen to the video’s audio, detect the notes and rhythm, then write them as a tab. In practice:</p>
<ol><li><strong>Copy the link</strong> of the YouTube video (a regular video or a Short).</li>
<li><strong>Paste it</strong> into the <a href="/en/guitar-tab-generator">guitar tab generator</a>.</li>
<li><strong>Pick guitar</strong>, then tab (or standard notation if you read music), and the part of the song to transcribe.</li>
<li><strong>Play along</strong> with the tab while the song plays, and slow it down if needed.</li></ol>
<p>It usually takes thirty seconds to a minute. With a paid plan, you can then export the tab to PDF, MIDI or MusicXML.</p>`],
        ['Which videos give the best tabs?', `<ul><li><strong>Clean sound</strong>: a studio version or a good live recording rather than a phone recording.</li>
<li><strong>A clearly audible guitar</strong>: solo acoustic guitar, a riff upfront, a solo intro.</li>
<li><strong>10 minutes max</strong>: for a longer song, pick the passage you want to practise.</li></ul>
<p>On very busy arrangements (several distorted guitars, an orchestra), some passages will need a touch-up. It’s an automatic transcription: always check the result by ear.</p>`],
        ['Which method should you pick?', `<ul><li><strong>A very famous song</strong>: start by searching for an existing tab.</li>
<li><strong>You want to train your ear</strong>: work it out yourself, with the video slowed down.</li>
<li><strong>A rare song, a cover, a live version, or no time</strong>: generate the tab, then fix the few passages that need it.</li></ul>
<p>Song not on YouTube (a rehearsal, a live show recorded on your phone, an MP3 you bought)? Upload the file instead: see <a href="/en/mp3-to-sheet-music">MP3 and audio to sheet music or tabs</a> (MP3, WAV, M4A or FLAC).</p>
<p>Not comfortable with tabs yet? Start with our guide on <a href="/en/learn/how-to-read-guitar-tabs">how to read guitar tabs</a>.</p>`],
      ],
      faq: [
        ['Can any YouTube video be turned into a tab?', 'Almost: videos and Shorts up to 10 minutes are accepted. Results are better when the guitar is clearly audible in the mix.'],
        ['Is it free?', 'Tablurio gives you 3 free 30-second previews. Full songs and exports come with the plans (one song for €4.99, Starter or Pro).'],
        ['Is the generated tab accurate?', 'It gets the vast majority of notes right, but it’s an automatic transcription: a very busy passage may need a touch-up.'],
        ['Can I open the tab in Guitar Pro?', 'Yes, through the MusicXML export, which Guitar Pro and MuseScore can open.'],
      ],
      ctaTitle: 'Paste a YouTube link, get the tab', ctaText: 'Try it on your song: 3 free 30-second previews.', ctaBtn: 'Generate a tab ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'alternative-klangio',
    tools: ['tablature-guitare', 'partition-piano', 'youtube-en-partition', 'mp3-en-partition'],
    date: '2026-11-25',
    updated: '2026-12-15',
    minutes: 6,
    fr: {
      slug: 'alternative-klangio',
      title: 'Alternative à Klangio : Tablurio vs Klangio (comparatif 2026) | Tablurio',
      description: 'Tablurio ou Klangio (Guitar2Tabs, Piano2Notes) ? Sources acceptées, instruments, essai gratuit, exports et prix comparés honnêtement pour choisir ton outil de transcription.',
      nav: 'Alternative à Klangio',
      h1: 'Alternative à Klangio : <em>Tablurio vs Klangio</em>',
      lead: 'Deux outils qui transforment un morceau en partition ou en tablature avec l’IA. Voici ce qui les distingue vraiment, pour choisir celui qui te convient.',
      teaser: 'Sources, instruments, essai gratuit, exports et prix : le comparatif honnête.',
      toc: 'Au sommaire',
      body: [
        ['En bref', `<p><strong>Klangio</strong> est une société de Berlin qui propose une famille d’applications de transcription, une par instrument : Guitar2Tabs, Piano2Notes, Sing2Notes, Drum2Notes et d’autres, plus un « Transcription Studio » multi-instrument. <strong>Tablurio</strong> réunit guitare, piano et voix dans une seule application web, et accepte aussi les liens Spotify et Deezer.</p>
<p>Les deux font bien le travail de base : tu donnes un morceau, l’IA écrit les notes. La différence se joue sur les sources, les instruments, la façon d’essayer et le modèle de prix.</p>`],
        ['Le tableau comparatif', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tablurio</th><th>Klangio</th></tr></thead><tbody>
<tr><td>Sources</td><td>Lien YouTube (et Shorts), Spotify, Deezer, fichier audio</td><td>Fichier audio, lien YouTube, enregistrement au micro</td></tr>
<tr><td>Instruments</td><td>Guitare (tab ou partition), piano, voix ; basse en bêta</td><td>Une app par instrument : guitare et basse, piano, voix, batterie, et d’autres</td></tr>
<tr><td>Applications</td><td>Une seule app web, en français et en anglais</td><td>Apps web et mobiles (iOS, Android), une par instrument</td></tr>
<tr><td>Essai gratuit</td><td>3 aperçus de 30 secondes</td><td>Démos illimitées des 20 premières secondes, sans compte</td></tr>
<tr><td>Exports</td><td>PDF, MIDI, MusicXML</td><td>PDF, MIDI, MusicXML, Guitar Pro</td></tr>
<tr><td>Prix</td><td>Un morceau 4,99 € (paiement unique), Starter 10 €/mois, Pro 19 €/mois</td><td>Abonnement par app ou pour toutes les apps</td></tr>
</tbody></table></div>
<p class="sp-note">Informations relevées sur les sites des deux outils en novembre 2026, vérifiées le 15 décembre 2026. Les offres de Klangio évoluent : vérifie ses prix actuels sur son site.</p>`],
        ['Quand choisir Klangio', `<ul><li>Tu veux transcrire la <strong>batterie</strong> ou d’autres instruments que Tablurio ne propose pas.</li>
<li>Tu veux <strong>t’enregistrer directement</strong> dans une app mobile.</li>
<li>Tu as besoin d’un export <strong>Guitar Pro</strong> natif.</li>
<li>Tu travailles sur des morceaux multi-instruments avec leur Transcription Studio.</li></ul>`],
        ['Quand choisir Tablurio', `<ul><li>Ton morceau est sur <strong>Spotify ou Deezer</strong> : colle le lien, Tablurio retrouve le morceau.</li>
<li>Tu joues de <strong>plusieurs instruments</strong> et veux tout dans une seule app, sans abonnement par instrument.</li>
<li>Tu veux <strong>comparer plusieurs versions</strong> : plusieurs moteurs transcrivent le morceau et Tablurio recommande la plus fidèle.</li>
<li>Tu préfères payer <strong>un seul morceau</strong> (4,99 €, sans abonnement) ou en euros, avec une app en français.</li>
<li>Tu veux t’entraîner avec la <strong>lecture audio synchronisée</strong> et ralentie.</li></ul>`],
        ['Le mieux : essayer les deux sur ton morceau', `<p>La qualité d’une transcription dépend beaucoup du morceau : mixage, instrument mis en avant, style de jeu. Les deux outils ont un essai gratuit. Teste le même passage sur chacun et garde celui qui te donne le résultat le plus juste.</p>
<p>Pour Tablurio, colle ton lien dans le <a href="/tablature-guitare">générateur de tablature guitare</a> ou l’outil <a href="/partition-piano">partition piano</a>.</p>`],
      ],
      faq: [
        ['Tablurio est-il gratuit comme Klangio ?', 'Les deux ont un essai gratuit : 3 aperçus de 30 secondes sur Tablurio, des démos illimitées des 20 premières secondes sur Klangio (avec PDF de l’extrait). Les morceaux entiers sont payants sur les deux.'],
        ['Lequel est le plus précis ?', 'Ça dépend du morceau. Les deux utilisent l’IA et peuvent se tromper sur un passage très chargé. Le plus fiable est de tester le même extrait sur les deux.'],
        ['Tablurio accepte-t-il les liens YouTube comme Klangio ?', 'Oui, ainsi que les liens Spotify et Deezer et les fichiers audio.'],
        ['Puis-je ouvrir le résultat dans Guitar Pro ?', 'Avec Tablurio, oui, via l’export MusicXML. Klangio propose aussi un export Guitar Pro natif.'],
      ],
      ctaTitle: 'Essaie Tablurio sur ton morceau', ctaText: '3 aperçus gratuits de 30 secondes, sans carte bancaire.', ctaBtn: 'Créer ma partition ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'klangio-alternative',
      title: 'Klangio Alternative: Tablurio vs Klangio (2026 Comparison) | Tablurio',
      description: 'Tablurio or Klangio (Guitar2Tabs, Piano2Notes)? Sources, instruments, free trial, exports and pricing compared honestly to help you pick a transcription tool.',
      nav: 'Klangio alternative',
      h1: 'Klangio alternative: <em>Tablurio vs Klangio</em>',
      lead: 'Two tools that turn a song into sheet music or tabs with AI. Here is what really sets them apart, so you can pick the one that suits you.',
      teaser: 'Sources, instruments, free trial, exports and pricing: an honest comparison.',
      toc: 'Contents',
      body: [
        ['In short', `<p><strong>Klangio</strong> is a Berlin company with a family of transcription apps, one per instrument: Guitar2Tabs, Piano2Notes, Sing2Notes, Drum2Notes and more, plus a multi-instrument “Transcription Studio”. <strong>Tablurio</strong> brings guitar, piano and vocals together in a single web app, and also accepts Spotify and Deezer links.</p>
<p>Both do the core job well: you give them a song, the AI writes the notes. The differences are in the sources, the instruments, how you try them and the pricing model.</p>`],
        ['Side-by-side comparison', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tablurio</th><th>Klangio</th></tr></thead><tbody>
<tr><td>Sources</td><td>YouTube link (and Shorts), Spotify, Deezer, audio file</td><td>Audio file, YouTube link, microphone recording</td></tr>
<tr><td>Instruments</td><td>Guitar (tab or notation), piano, vocals; bass in beta</td><td>One app per instrument: guitar and bass, piano, vocals, drums and more</td></tr>
<tr><td>Apps</td><td>One web app, in English and French</td><td>Web and mobile apps (iOS, Android), one per instrument</td></tr>
<tr><td>Free trial</td><td>3 previews of 30 seconds</td><td>Unlimited demos of the first 20 seconds, no account</td></tr>
<tr><td>Exports</td><td>PDF, MIDI, MusicXML</td><td>PDF, MIDI, MusicXML, Guitar Pro</td></tr>
<tr><td>Pricing</td><td>One song €4.99 (one-time), Starter €10/month, Pro €19/month</td><td>Subscription per app or for all apps</td></tr>
</tbody></table></div>
<p class="sp-note">Information gathered from both tools’ websites in November 2026, checked on December 15, 2026. Klangio’s plans change: check its current prices on its site.</p>`],
        ['When to pick Klangio', `<ul><li>You want to transcribe <strong>drums</strong> or other instruments Tablurio doesn’t offer.</li>
<li>You want to <strong>record yourself</strong> directly in a mobile app.</li>
<li>You need a native <strong>Guitar Pro</strong> export.</li>
<li>You work on multi-instrument songs with their Transcription Studio.</li></ul>`],
        ['When to pick Tablurio', `<ul><li>Your song is on <strong>Spotify or Deezer</strong>: paste the link and Tablurio finds the song.</li>
<li>You play <strong>several instruments</strong> and want everything in one app, without a subscription per instrument.</li>
<li>You want to <strong>compare versions</strong>: several engines transcribe the song and Tablurio recommends the closest one.</li>
<li>You’d rather <strong>pay for one song</strong> (€4.99, no subscription).</li>
<li>You want to practise with <strong>synced, slowed-down audio playback</strong>.</li></ul>`],
        ['Best option: try both on your song', `<p>Transcription quality depends a lot on the song: the mix, which instrument stands out, the playing style. Both tools have a free trial. Test the same passage on each and keep the one that gets it closest.</p>
<p>For Tablurio, paste your link into the <a href="/en/guitar-tab-generator">guitar tab generator</a> or the <a href="/en/piano-sheet-music">piano sheet music</a> tool.</p>`],
      ],
      faq: [
        ['Is Tablurio free like Klangio?', 'Both have a free trial: 3 previews of 30 seconds on Tablurio, unlimited demos of the first 20 seconds on Klangio (with a PDF of the excerpt). Full songs are paid on both.'],
        ['Which one is more accurate?', 'It depends on the song. Both use AI and can get a very busy passage wrong. The most reliable way is to test the same excerpt on both.'],
        ['Does Tablurio accept YouTube links like Klangio?', 'Yes, as well as Spotify and Deezer links and audio files.'],
        ['Can I open the result in Guitar Pro?', 'With Tablurio, yes, through the MusicXML export. Klangio also offers a native Guitar Pro export.'],
      ],
      ctaTitle: 'Try Tablurio on your song', ctaText: '3 free 30-second previews, no credit card.', ctaBtn: 'Get my sheet music ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'alternative-songsterr',
    tools: ['tablature-guitare', 'youtube-en-partition'],
    date: '2026-11-25',
    updated: '2026-12-15',
    minutes: 6,
    fr: {
      slug: 'alternative-songsterr',
      title: 'Alternative à Songsterr : Songsterr ou Tablurio ? | Tablurio',
      description: 'Songsterr a une immense bibliothèque de tabs et un outil de transcription IA. Ce que fait chacun, les prix, et quand Tablurio est le meilleur choix.',
      nav: 'Alternative à Songsterr',
      h1: 'Alternative à Songsterr : <em>Songsterr ou Tablurio ?</em>',
      lead: 'Songsterr n’est plus seulement une bibliothèque : il transcrit aussi un lien YouTube ou un fichier audio avec l’IA. Voici les vraies différences avec Tablurio, y compris là où Songsterr est meilleur.',
      teaser: 'Bibliothèque, transcription IA, prix : le comparatif honnête, mis à jour en décembre 2026.',
      toc: 'Au sommaire',
      body: [
        ['Ce que fait Songsterr aujourd’hui', `<p><strong>Songsterr</strong>, c’est d’abord une énorme <strong>bibliothèque de tablatures</strong> guitare, basse et batterie, avec un lecteur qui joue la tab en rythme sur l’audio original. Si ton morceau y est, c’est souvent la meilleure option : la tab a été écrite et corrigée par des humains.</p>
<p>Songsterr propose aussi une <strong>transcription par IA</strong> : tu colles un lien YouTube ou tu importes un fichier audio, et il écrit la tab. Son abonnement Plus (9,99 $/mois) inclut 50 transcriptions de morceaux complets par mois et l’export MIDI et Guitar Pro.</p>
<p><strong>Tablurio</strong> fait la même chose côté transcription, avec une autre approche : liens Spotify et Deezer acceptés, partition piano ou voix, plusieurs versions comparées pour chaque morceau, et possibilité de payer un seul morceau sans abonnement.</p>`],
        ['Le tableau comparatif', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tablurio</th><th>Songsterr</th></tr></thead><tbody>
<tr><td>Bibliothèque de tabs écrites à la main</td><td>Non</td><td>Oui, très grande</td></tr>
<tr><td>Transcription IA</td><td>Oui</td><td>Oui (Songsterr Plus)</td></tr>
<tr><td>Sources</td><td>Lien YouTube, Spotify, Deezer, fichier audio</td><td>Lien YouTube, fichier audio</td></tr>
<tr><td>Sorties</td><td>Tab guitare, partition piano, partition voix ; basse en bêta</td><td>Tabs guitare, basse, batterie et autres instruments</td></tr>
<tr><td>Exports</td><td>PDF, MIDI, MusicXML</td><td>MIDI, Guitar Pro (avec Plus)</td></tr>
<tr><td>Essai</td><td>3 aperçus gratuits de 30 secondes</td><td>Lecture des tabs gratuite ; transcription IA avec Plus</td></tr>
<tr><td>Prix</td><td>Un morceau 4,99 € (paiement unique), Starter 10 €/mois, Pro 19 €/mois</td><td>Songsterr Plus 9,99 $/mois, 50 transcriptions complètes par mois</td></tr>
<tr><td>Langue</td><td>Français et anglais</td><td>Anglais</td></tr>
</tbody></table></div>
<p class="sp-note">Informations relevées sur songsterr.com (pages Plus et transcription IA) le 15 décembre 2026. Les offres évoluent : vérifie les conditions actuelles sur le site de Songsterr.</p>`],
        ['Là où Songsterr est meilleur', `<ul><li>Ton morceau est <strong>dans sa bibliothèque</strong> : une tab écrite et vérifiée par des humains reste plus fiable qu’une transcription automatique, la nôtre comprise.</li>
<li>Tu joues de la <strong>batterie</strong> ou de la <strong>basse</strong> (chez Tablurio, la basse est encore en bêta).</li>
<li>Tu veux un fichier <strong>Guitar Pro</strong> natif.</li>
<li>Tu transcris <strong>beaucoup de morceaux chaque mois</strong> : 50 transcriptions complètes pour 9,99 $ revient moins cher par morceau qu’un abonnement Starter.</li></ul>`],
        ['Là où Tablurio est meilleur', `<ul><li>Ton morceau est sur <strong>Spotify ou Deezer</strong> : colle le lien, Tablurio retrouve la bonne version.</li>
<li>Tu veux une <strong>partition piano ou voix</strong> lisible, pas seulement une tablature.</li>
<li>Tu veux <strong>un seul morceau</strong> sans t’abonner : 4,99 €, paiement unique, après un aperçu gratuit.</li>
<li>Tu veux <strong>comparer plusieurs versions</strong> : plusieurs moteurs transcrivent le morceau et Tablurio te recommande la plus fidèle.</li>
<li>Tu veux un fichier <strong>MusicXML ou PDF</strong> à ouvrir dans MuseScore, Sibelius ou Guitar Pro.</li>
<li>Tu préfères une app <strong>en français</strong>, payée en euros.</li></ul>`],
        ['Comment choisir en pratique', `<p>Cherche d’abord ton morceau dans la bibliothèque de Songsterr : s’il y est, garde cette tab. S’il n’y est pas, ou s’il te faut une partition piano ou voix, teste le même passage sur les deux outils de transcription. La qualité dépend beaucoup de l’enregistrement (mixage, instrument mis en avant, style de jeu) : l’essai sur ton propre morceau vaut mieux que n’importe quel comparatif.</p>
<p>Pour Tablurio, colle ton lien dans le <a href="/tablature-guitare">générateur de tablature guitare</a>. Débutant ? Commence par notre guide <a href="/apprendre/lire-une-tablature-guitare">pour lire une tablature guitare</a>.</p>`],
      ],
      faq: [
        ['Songsterr fait-il de la transcription par IA ?', 'Oui. Avec Songsterr Plus, tu colles un lien YouTube ou importes un fichier audio et l’IA écrit la tab. L’abonnement inclut 50 transcriptions complètes par mois (décembre 2026).'],
        ['Tablurio remplace-t-il Songsterr ?', 'Pas pour les morceaux déjà présents dans la bibliothèque de Songsterr : une tab vérifiée à la main y reste plus fiable. Tablurio est utile pour les liens Spotify et Deezer, les partitions piano et voix, et pour payer un seul morceau.'],
        ['Tablurio est-il gratuit ?', 'Tu as 3 aperçus gratuits de 30 secondes. Les morceaux entiers et les exports sont inclus dans les offres (un morceau à 4,99 €, Starter ou Pro).'],
        ['Puis-je ouvrir une tab Tablurio dans Guitar Pro ?', 'Oui, via l’export MusicXML, que Guitar Pro sait importer. Tablurio ne propose pas d’export Guitar Pro natif.'],
      ],
      ctaTitle: 'Teste ton morceau', ctaText: 'Colle un lien et compare toi-même. 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Générer une tablature ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'songsterr-alternative',
      title: 'Songsterr Alternative: Songsterr or Tablurio? | Tablurio',
      description: 'Songsterr has a huge tab library and an AI transcription tool. What each one does, pricing, and when Tablurio is the better pick.',
      nav: 'Songsterr alternative',
      h1: 'Songsterr alternative: <em>Songsterr or Tablurio?</em>',
      lead: 'Songsterr is no longer just a library: it also transcribes a YouTube link or an audio file with AI. Here are the real differences with Tablurio, including where Songsterr is better.',
      teaser: 'Library, AI transcription, pricing: an honest comparison, updated December 2026.',
      toc: 'Contents',
      body: [
        ['What Songsterr does today', `<p><strong>Songsterr</strong> is first a huge <strong>tab library</strong> for guitar, bass and drums, with a player that plays the tab in time with the original audio. If your song is there, it’s often the best option: the tab was written and corrected by people.</p>
<p>Songsterr also offers <strong>AI transcription</strong>: paste a YouTube link or upload an audio file and it writes the tab. Its Plus plan ($9.99/month) includes 50 full-song transcriptions per month and MIDI and Guitar Pro export.</p>
<p><strong>Tablurio</strong> does the same on the transcription side, with a different approach: Spotify and Deezer links, piano or vocal sheet music, several versions compared for each song, and the option to pay for a single song with no subscription.</p>`],
        ['Side-by-side comparison', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tablurio</th><th>Songsterr</th></tr></thead><tbody>
<tr><td>Library of hand-written tabs</td><td>No</td><td>Yes, very large</td></tr>
<tr><td>AI transcription</td><td>Yes</td><td>Yes (Songsterr Plus)</td></tr>
<tr><td>Sources</td><td>YouTube, Spotify, Deezer link, audio file</td><td>YouTube link, audio file</td></tr>
<tr><td>Output</td><td>Guitar tab, piano sheet music, vocal sheet music; bass in beta</td><td>Guitar, bass, drum tabs and other instruments</td></tr>
<tr><td>Exports</td><td>PDF, MIDI, MusicXML</td><td>MIDI, Guitar Pro (with Plus)</td></tr>
<tr><td>Trial</td><td>3 free 30-second previews</td><td>Free tab viewing; AI transcription with Plus</td></tr>
<tr><td>Pricing</td><td>One song €4.99 (one-time), Starter €10/month, Pro €19/month</td><td>Songsterr Plus $9.99/month, 50 full transcriptions per month</td></tr>
<tr><td>Language</td><td>English and French</td><td>English</td></tr>
</tbody></table></div>
<p class="sp-note">Information gathered from songsterr.com (Plus and AI transcription pages) on December 15, 2026. Plans change: check Songsterr’s current terms on its site.</p>`],
        ['Where Songsterr is better', `<ul><li>Your song is <strong>in its library</strong>: a tab written and checked by people is still more reliable than any automatic transcription, ours included.</li>
<li>You play <strong>drums</strong> or <strong>bass</strong> (bass is still in beta on Tablurio).</li>
<li>You need a native <strong>Guitar Pro</strong> file.</li>
<li>You transcribe <strong>lots of songs every month</strong>: 50 full transcriptions for $9.99 is cheaper per song than a Starter plan.</li></ul>`],
        ['Where Tablurio is better', `<ul><li>Your song is on <strong>Spotify or Deezer</strong>: paste the link and Tablurio finds the right version.</li>
<li>You want readable <strong>piano or vocal sheet music</strong>, not just a tab.</li>
<li>You want <strong>one song</strong> without subscribing: €4.99, one-time payment, after a free preview.</li>
<li>You want to <strong>compare several versions</strong>: several engines transcribe the song and Tablurio recommends the most faithful one.</li>
<li>You want a <strong>MusicXML or PDF</strong> file to open in MuseScore, Sibelius or Guitar Pro.</li></ul>`],
        ['How to choose in practice', `<p>Look for your song in Songsterr’s library first: if it’s there, keep that tab. If it isn’t, or if you need piano or vocal sheet music, try the same passage on both transcription tools. Quality depends a lot on the recording (mix, which instrument stands out, playing style): a test on your own song beats any comparison.</p>
<p>For Tablurio, paste your link into the <a href="/en/guitar-tab-generator">guitar tab generator</a>. Just starting out? Read our guide on <a href="/en/learn/how-to-read-guitar-tabs">how to read guitar tabs</a>.</p>`],
      ],
      faq: [
        ['Does Songsterr do AI transcription?', 'Yes. With Songsterr Plus you paste a YouTube link or upload an audio file and the AI writes the tab. The plan includes 50 full transcriptions per month (December 2026).'],
        ['Does Tablurio replace Songsterr?', 'Not for songs already in Songsterr’s library: a hand-checked tab is more reliable there. Tablurio is useful for Spotify and Deezer links, piano and vocal sheet music, and paying for a single song.'],
        ['Is Tablurio free?', 'You get 3 free 30-second previews. Full songs and exports come with the plans (one song for €4.99, Starter or Pro).'],
        ['Can I open a Tablurio tab in Guitar Pro?', 'Yes, through the MusicXML export, which Guitar Pro can import. Tablurio has no native Guitar Pro export.'],
      ],
      ctaTitle: 'Test your song', ctaText: 'Paste a link and compare for yourself. 3 free 30-second previews.', ctaBtn: 'Generate a tab ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'partition-ou-tablature',
    tools: ['tablature-guitare', 'partition-piano'],
    date: '2026-11-30',
    updated: '2026-12-28',
    minutes: 7,
    fr: {
      slug: 'partition-ou-tablature',
      title: 'Partition ou tablature : laquelle choisir ? | Tablurio',
      description: 'Partition ou tablature : ce que chacune indique vraiment, leurs limites, et laquelle choisir selon ton instrument, ton style et ton objectif.',
      nav: 'Partition ou tablature ?',
      h1: 'Partition ou tablature : <em>laquelle choisir ?</em>',
      lead: 'La tab te dit où poser les doigts, la partition te dit quelle note jouer et combien de temps. Selon ton instrument et ce que tu veux jouer, l’une des deux te fera gagner des mois.',
      teaser: 'Ce que chacune indique vraiment, leurs limites, et laquelle choisir selon ton instrument et ton objectif.',
      toc: 'Au sommaire',
      body: [
        ['La réponse courte', `<p>Tout dépend de ton instrument et de ce que tu veux en faire :</p>
<ul><li><strong>Tu joues de la guitare (ou de la basse) et tu veux jouer tes morceaux préférés</strong> : commence par la <strong>tablature</strong>. Tu joues ton premier riff le jour même.</li>
<li><strong>Tu joues du piano</strong> : c’est la <strong>partition</strong>. La tablature est faite pour les instruments à cordes avec des cases ; au piano, chaque note correspond à une seule touche, la partition suffit.</li>
<li><strong>Tu vises le classique, le jazz, le conservatoire ou jouer avec d’autres instruments</strong> : apprends la <strong>partition</strong>, au moins les bases.</li></ul>
<p>Et dans la pratique, beaucoup de guitaristes finissent par utiliser <strong>les deux en même temps</strong>. On y revient plus bas.</p>`],
        ['Ce que dit une tablature (et ce qu’elle ne dit pas)', `<p>Une <strong>tablature</strong> est un plan du manche. Chaque ligne représente une corde, chaque chiffre la case à appuyer. Tu sais exactement où mettre les doigts, sans connaître le nom des notes :</p>
${tab(['e|-----0-----0-----', 'B|---1-----1-------', 'G|-0-----0---------', 'D|-----------------', 'A|-3---------------', 'E|-----------------'])}
<p>Ses points forts :</p>
<ul><li><strong>Aucun prérequis</strong> : quelques minutes suffisent pour lire une tab simple.</li>
<li><strong>La bonne position</strong> : sur une guitare, la même note existe à plusieurs endroits du manche. La tab tranche pour toi.</li>
<li><strong>Les techniques de guitare</strong> : slides, bends, hammer-on, palm mute ont leurs symboles.</li></ul>
<p>Sa grande limite : <strong>le rythme</strong>. Une tab écrite à la main ne dit pas combien de temps tenir chaque note. Tu dois connaître le morceau à l’oreille pour le jouer juste. Les tabs « avec rythme » (format Guitar Pro ou MusicXML) règlent ce problème en ajoutant les durées au-dessus des chiffres.</p>
<p>Si tu débutes, notre guide <a href="/apprendre/lire-une-tablature-guitare">pour lire une tablature guitare</a> t’explique tous les symboles.</p>`],
        ['Ce que dit une partition', `<p>Une <strong>partition</strong> écrit les notes sur une portée de 5 lignes : leur <strong>hauteur</strong> (quelle note), leur <strong>durée</strong> (combien de temps), les silences, le tempo, les nuances. C’est un langage commun à tous les instruments : un pianiste, un violoniste et un guitariste peuvent lire la même partition.</p>
<ul><li><strong>Le rythme est toujours écrit</strong> : tu peux jouer un morceau que tu n’as jamais entendu.</li>
<li><strong>Elle se partage</strong> : indispensable pour jouer en groupe avec d’autres instruments, en orchestre ou au conservatoire.</li>
<li><strong>Tout le répertoire</strong> : la musique classique et une grande partie du jazz ne s’écrivent qu’en partition.</li></ul>
<p>Ses limites : elle demande d’apprendre le solfège, ce qui prend du temps. Et pour un guitariste, elle ne dit pas <strong>où</strong> jouer la note sur le manche : c’est à toi de choisir la position.</p>`],
        ['Le tableau comparatif', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tablature</th><th>Partition</th></tr></thead><tbody>
<tr><td><strong>Indique</strong></td><td>La corde et la case</td><td>La note, sa durée, le tempo</td></tr>
<tr><td><strong>Rythme</strong></td><td>Pas toujours (selon le format)</td><td>Toujours</td></tr>
<tr><td><strong>Prise en main</strong></td><td>Quelques minutes</td><td>Plusieurs semaines pour les bases</td></tr>
<tr><td><strong>Instruments</strong></td><td>Guitare, basse, ukulélé…</td><td>Tous</td></tr>
<tr><td><strong>Idéal pour</strong></td><td>Rock, pop, folk, metal, jouer vite ses morceaux</td><td>Piano, classique, jazz, jeu en groupe</td></tr>
</tbody></table></div>`],
        ['Guitare : la tab d’abord, puis le rythme', `<p>Pour la grande majorité des guitaristes qui jouent du rock, de la pop ou du folk, la tablature est le bon point de départ. La plupart des tabs disponibles en ligne sont écrites pour la guitare, et tu progresses plus vite en jouant des morceaux que tu aimes qu’en déchiffrant des exercices.</p>
<p>Le piège, c’est de rester bloqué sur des tabs sans rythme. Le bon réflexe : <strong>écouter le morceau en suivant la tab</strong>, ou utiliser une tab synchronisée avec l’audio. Puis, petit à petit, apprendre à lire les figures de rythme (noire, croche, double-croche) : c’est la partie du solfège la plus utile pour un guitariste, et elle s’apprend en quelques séances.</p>
<p>Le format le plus pratique au quotidien est <strong>hybride</strong> : la portée en haut, la tablature en dessous. La tab te donne la position, la portée te donne le rythme. Beaucoup de recueils de guitare sont édités ainsi.</p>`],
        ['Piano : la partition, sans hésiter', `<p>Au piano, la question ne se pose presque pas. Chaque note correspond à une seule touche, donc la tablature n’apporte rien. La partition piano s’écrit sur <strong>deux portées</strong> : clé de sol pour la main droite, clé de fa pour la main gauche.</p>
<p>Si le solfège te freine, deux astuces :</p>
<ul><li><strong>Apprends d’abord la clé de sol</strong> (main droite, la mélodie), puis la clé de fa.</li>
<li><strong>Joue avec l’audio</strong> : suivre la partition pendant que le morceau défile, en ralentissant si besoin, aide énormément à associer ce que tu vois à ce que tu entends.</li></ul>
<p>Pour récupérer la partition d’une chanson que tu entends sur YouTube ou Spotify, regarde notre page <a href="/partition-piano">partition piano</a>.</p>`],
        ['Et si ton morceau n’existe ni en tab ni en partition ?', `<p>C’est souvent là que ça coince : la tab trouvée est fausse, la partition est payante à l’unité, ou le morceau (une reprise, un live, un titre peu connu) n’a tout simplement rien.</p>
<p>Avec Tablurio, tu colles le lien YouTube, Spotify ou Deezer du morceau (ou tu <a href="/mp3-en-partition">importes son fichier audio</a> : MP3, WAV, M4A, FLAC), tu choisis ton instrument, puis <strong>la tablature ou la partition</strong> selon ce que tu sais lire. Tu peux lire le résultat pendant que le morceau joue, et le ralentir. C’est une transcription automatique : vérifie toujours les passages chargés à l’oreille. Tu veux voir comment ça marche sur un exemple ? Lis <a href="/apprendre/transformer-video-youtube-en-tablature">comment transformer une chanson YouTube en tablature</a>.</p>`],
      ],
      faq: [
        ['Faut-il apprendre le solfège pour jouer de la guitare ?', 'Non. La tablature suffit pour jouer la plupart des morceaux rock, pop ou folk. Apprendre à lire le rythme reste très utile, et c’est la partie du solfège qui sert le plus aux guitaristes.'],
        ['La tablature, c’est de la triche ?', 'Non. C’est une notation pensée pour les instruments à cordes, et la plupart des guitaristes s’en servent. Elle a juste une limite : le rythme n’est pas toujours écrit.'],
        ['Existe-t-il des tablatures pour piano ?', 'Il existe des notations simplifiées, mais elles restent rares et peu pratiques. Au piano, la partition est la notation standard, et elle s’apprend très bien en commençant par la main droite.'],
        ['Peut-on avoir la partition et la tablature d’un même morceau ?', 'Oui. Beaucoup de recueils de guitare affichent la portée et la tab l’une au-dessus de l’autre. Sur Tablurio, tu choisis la tablature ou la partition au moment de générer le morceau.'],
      ],
      ctaTitle: 'Tab ou partition, à toi de choisir', ctaText: 'Colle un lien et récupère la tablature ou la partition de ton morceau. 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Essayer avec mon morceau ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'sheet-music-vs-tab',
      title: 'Sheet music vs tab: which one should you learn? | Tablurio',
      description: 'Sheet music or guitar tab: what each one really tells you, their limits, and which to pick for your instrument, your style and your goals.',
      nav: 'Sheet music vs tab',
      h1: 'Sheet music vs tab: <em>which one should you learn?</em>',
      lead: 'Tab tells you where to put your fingers; sheet music tells you which note to play and for how long. Depending on your instrument and what you want to play, one of them will save you months.',
      teaser: 'What each one really tells you, their limits, and which to pick for your instrument and goals.',
      toc: 'Contents',
      body: [
        ['The short answer', `<p>It depends on your instrument and what you want to do with it:</p>
<ul><li><strong>You play guitar (or bass) and want to play your favourite songs</strong>: start with <strong>tab</strong>. You’ll play your first riff on day one.</li>
<li><strong>You play piano</strong>: go with <strong>sheet music</strong>. Tab is made for fretted string instruments; on a piano each note has exactly one key, so standard notation is all you need.</li>
<li><strong>You’re aiming for classical, jazz, formal lessons or playing with other instruments</strong>: learn <strong>standard notation</strong>, at least the basics.</li></ul>
<p>In practice, many guitarists end up using <strong>both at the same time</strong>. More on that below.</p>`],
        ['What tab tells you (and what it doesn’t)', `<p><strong>Tab</strong> is a map of the fretboard. Each line is a string, each number is the fret to press. You know exactly where your fingers go, without knowing the names of the notes:</p>
${tab(['e|-----0-----0-----', 'B|---1-----1-------', 'G|-0-----0---------', 'D|-----------------', 'A|-3---------------', 'E|-----------------'])}
<p>What it does well:</p>
<ul><li><strong>No prior knowledge</strong>: a few minutes are enough to read a simple tab.</li>
<li><strong>The right position</strong>: on guitar, the same note exists in several places on the neck. Tab makes the choice for you.</li>
<li><strong>Guitar techniques</strong>: slides, bends, hammer-ons and palm muting all have their own symbols.</li></ul>
<p>Its big weakness is <strong>rhythm</strong>. A hand-written tab doesn’t tell you how long to hold each note, so you need to know the song by ear to play it right. Tabs “with rhythm” (Guitar Pro or MusicXML format) fix this by adding note lengths above the numbers.</p>
<p>New to tabs? Our guide on <a href="/en/learn/how-to-read-guitar-tabs">how to read guitar tabs</a> covers every symbol.</p>`],
        ['What sheet music tells you', `<p><strong>Sheet music</strong> writes notes on a five-line staff: their <strong>pitch</strong> (which note), their <strong>length</strong> (how long), the rests, the tempo, the dynamics. It’s a shared language: a pianist, a violinist and a guitarist can all read the same score.</p>
<ul><li><strong>Rhythm is always written down</strong>: you can play a song you’ve never heard.</li>
<li><strong>It’s shareable</strong>: essential for playing with other instruments, in an orchestra or in formal lessons.</li>
<li><strong>The whole repertoire</strong>: classical music and much of jazz only exist as standard notation.</li></ul>
<p>The downside: you have to learn to read music, which takes time. And for guitarists, it doesn’t say <strong>where</strong> on the neck to play each note; you pick the position yourself.</p>`],
        ['Side-by-side comparison', `<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>Tab</th><th>Sheet music</th></tr></thead><tbody>
<tr><td><strong>Tells you</strong></td><td>String and fret</td><td>Note, length, tempo</td></tr>
<tr><td><strong>Rhythm</strong></td><td>Not always (depends on the format)</td><td>Always</td></tr>
<tr><td><strong>Learning curve</strong></td><td>A few minutes</td><td>Several weeks for the basics</td></tr>
<tr><td><strong>Instruments</strong></td><td>Guitar, bass, ukulele…</td><td>All of them</td></tr>
<tr><td><strong>Best for</strong></td><td>Rock, pop, folk, metal, learning songs fast</td><td>Piano, classical, jazz, ensemble playing</td></tr>
</tbody></table></div>`],
        ['Guitar: tab first, then rhythm', `<p>For most guitarists who play rock, pop or folk, tab is the right place to start. Most tabs you’ll find online are written for guitar, and you improve faster by playing songs you love than by sight-reading exercises.</p>
<p>The trap is getting stuck with tabs that have no rhythm. The fix: <strong>listen to the song while following the tab</strong>, or use a tab that’s synced with the audio. Then gradually learn to read rhythm (quarter notes, eighth notes, sixteenths): it’s the most useful part of music reading for a guitarist, and it only takes a few sessions.</p>
<p>The most practical format day to day is <strong>hybrid</strong>: the staff on top, the tab underneath. The tab gives you the position, the staff gives you the rhythm. Many guitar songbooks are printed this way.</p>`],
        ['Piano: sheet music, no question', `<p>On piano, the question barely comes up. Each note has exactly one key, so tab adds nothing. Piano music is written on <strong>two staves</strong>: treble clef for the right hand, bass clef for the left.</p>
<p>If reading music feels like a wall, two tips:</p>
<ul><li><strong>Learn treble clef first</strong> (right hand, the melody), then bass clef.</li>
<li><strong>Play along with the audio</strong>: following the score while the song plays, slowed down if needed, helps you connect what you see with what you hear.</li></ul>
<p>To get the sheet music of a song you heard on YouTube or Spotify, see our <a href="/en/piano-sheet-music">piano sheet music</a> page.</p>`],
        ['What if your song has neither a tab nor a score?', `<p>That’s often where it gets stuck: the tab you found is wrong, the sheet music costs money for a single song, or the track (a cover, a live version, a lesser-known song) simply has nothing.</p>
<p>With Tablurio, you paste the song’s YouTube, Spotify or Deezer link (or <a href="/en/mp3-to-sheet-music">upload its audio file</a>: MP3, WAV, M4A, FLAC), pick your instrument, then <strong>tab or standard notation</strong> depending on what you read. You can follow the result while the song plays, and slow it down. It’s an automatic transcription, so always check busy passages by ear. Want to see it on an example? Read <a href="/en/learn/youtube-to-guitar-tabs">how to turn a YouTube song into guitar tabs</a>.</p>`],
      ],
      faq: [
        ['Do I need to read music to play guitar?', 'No. Tab is enough to play most rock, pop and folk songs. Learning to read rhythm is still very useful, and it’s the part of music reading guitarists use the most.'],
        ['Is using tab cheating?', 'No. It’s a notation designed for string instruments, and most guitarists use it. Its only real limit is that rhythm isn’t always written down.'],
        ['Is there tab for piano?', 'Some simplified notations exist, but they’re rare and impractical. On piano, standard notation is the norm, and it’s easy to start with the right hand.'],
        ['Can I get both the sheet music and the tab of a song?', 'Yes. Many guitar songbooks show the staff and the tab one above the other. On Tablurio, you choose tab or standard notation when you generate the song.'],
      ],
      ctaTitle: 'Tab or sheet music, your call', ctaText: 'Paste a link and get the tab or the sheet music of your song. 3 free 30-second previews.', ctaBtn: 'Try it with my song ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'morceaux-faciles-guitare',
    tools: ['tablature-guitare'],
    date: '2026-12-07',
    minutes: 9,
    fr: {
      slug: 'morceaux-faciles-guitare-debutant',
      title: 'Morceaux faciles à la guitare pour débutant | Tablurio',
      description: 'Morceaux faciles à la guitare pour débutant en 4 paliers : accords, capo, rythme à gratter, et comment savoir si ton morceau préféré est jouable.',
      nav: 'Morceaux faciles à la guitare',
      h1: 'Morceaux faciles à la guitare <em>pour débutant</em>',
      lead: 'Dix morceaux classés en quatre paliers, avec les accords, le capo et le rythme à gratter. Et surtout : comment savoir seul si la chanson que tu as en tête est jouable maintenant.',
      teaser: 'Dix morceaux classés en 4 paliers, avec accords, capo et rythme, et la méthode pour juger n’importe quelle chanson.',
      toc: 'Au sommaire',
      body: [
        ['Ce qui rend un morceau facile (ou pas)', `<p>Les listes de <strong>morceaux faciles à la guitare pour débutant</strong> se ressemblent toutes, et pourtant un titre « facile » peut te bloquer pendant des semaines. La raison : la difficulté ne vient pas du nombre d’accords, elle vient de quatre choses précises.</p>
<ul><li><strong>Les accords eux-mêmes.</strong> Mi mineur, la mineur, ré, sol, do, la, mi : ce sont des accords ouverts, sans barré. Un morceau qui demande un fa barré n’est plus un morceau de débutant, sauf astuce (on y vient).</li>
<li><strong>La vitesse des changements.</strong> Deux accords qui changent toutes les deux mesures, c’est facile. Quatre accords qui changent à chaque temps, beaucoup moins.</li>
<li><strong>Le rythme de la main droite.</strong> Un coup vers le bas sur chaque temps, tout le monde y arrive. Un rythme à contretemps, il faut le travailler.</li>
<li><strong>Le tempo.</strong> Un morceau lent te laisse le temps de placer tes doigts.</li></ul>
<p>Garde ces quatre critères en tête : ils te serviront à la fin pour juger n’importe quelle chanson, pas seulement celles de cette liste.</p>`],
        ['Le kit de départ : 7 accords ouverts', `<p>Tous les morceaux ci-dessous se jouent avec ces accords. Lis-les comme une <a href="/apprendre/lire-une-tablature-guitare">tablature</a> : chaque colonne est un accord, les chiffres sont les cases, <strong>x</strong> veut dire qu’on ne joue pas la corde.</p>
${tab(['e|--0---0---0---3---2---0---0--', 'B|--0---1---1---0---3---2---0--', 'G|--0---2---0---0---2---2---1--', 'D|--2---2---2---0---0---2---2--', 'A|--2---0---3---2---x---0---2--', 'E|--0---x---x---3---x---x---0--', '   Em  Am  C   G   D   A   E'])}
<p>Commence par <strong>mi mineur (Em)</strong> et <strong>la mineur (Am)</strong> : pour passer de l’un à l’autre, décale tes deux doigts d’une corde vers les aigus et ajoute l’index sur la corde de si, case 1. C’est le premier changement d’accord à maîtriser.</p>`],
        ['Deux rythmes à gratter pour tout jouer', `<p>Les tablatures trouvées en ligne donnent souvent les accords sans dire <strong>comment</strong> gratter. Deux rythmes suffisent pour débuter. Compte « 1 et 2 et 3 et 4 et » à voix haute, B = coup vers le bas, H = coup vers le haut :</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>1</th><th>et</th><th>2</th><th>et</th><th>3</th><th>et</th><th>4</th><th>et</th></tr></thead><tbody>
<tr><td><strong>Rythme 1</strong></td><td>B</td><td></td><td>B</td><td></td><td>B</td><td></td><td>B</td><td></td></tr>
<tr><td><strong>Rythme 2</strong></td><td>B</td><td></td><td>B</td><td>H</td><td></td><td>H</td><td>B</td><td>H</td></tr>
</tbody></table></div>
<p>Le secret du rythme 2 : ta main ne s’arrête jamais. Elle monte et descend en continu, et tu touches les cordes seulement sur les cases marquées. Sur le « 3 », tu passes au-dessus des cordes sans les toucher.</p>`],
        ['Palier 1 : deux accords pour démarrer', `<p><strong>A Horse with No Name (America)</strong> est le classique du tout premier morceau : deux accords, mi mineur et une forme de ré simplifiée (notée D6add9/F# dans certaines grilles), qui se jouent en gardant une partie des doigts au même endroit. C’est aussi le morceau qu’un membre conseille à un débutant découragé sur le forum HGuitare, justement parce qu’il n’a que deux accords très simples.</p>
<p>Objectif du palier : enchaîner les deux accords sans t’arrêter, au rythme 1, pendant toute une minute.</p>`],
        ['Palier 2 : trois accords, sans barré', `<p>Trois accords, c’est la base d’une énorme partie de la pop, du rock et du folk. Les quatre morceaux de ce palier n’utilisent que des accords ouverts :</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Morceau</th><th>Accords</th><th>Capo</th></tr></thead><tbody>
<tr><td><strong>Three Little Birds</strong> (Bob Marley)</td><td>La, Ré, Mi (A, D, E)</td><td>Non</td></tr>
<tr><td><strong>Bad Moon Rising</strong> (Creedence Clearwater Revival)</td><td>Ré, La, Sol (D, A, G)</td><td>Non</td></tr>
<tr><td><strong>Free Fallin’</strong> (Tom Petty)</td><td>Ré, Sol, La (D, G, A)</td><td>Case 3</td></tr>
<tr><td><strong>What’s Up?</strong> (4 Non Blondes)</td><td>Sol, La mineur, Do (G, Am, C)</td><td>Case 2</td></tr>
</tbody></table></div>
<p>Commence par <strong>Bad Moon Rising</strong> ou <strong>Free Fallin’</strong> : ce sont les mêmes trois accords, donc ce que tu travailles sur l’un sert directement à l’autre. Garde <strong>What’s Up?</strong> pour la fin du palier : le passage de sol à la mineur demande de déplacer tous les doigts.</p>`],
        ['Le capo, ton meilleur allié', `<p>Le <strong>capodastre</strong> (capo) se pince sur le manche et raccourcit toutes les cordes d’un coup. Il te permet de jouer dans la tonalité de l’enregistrement en gardant des formes d’accords ouverts faciles. C’est l’astuce qu’utilise MusicRadar dans sa sélection pour débutants : mettre un capo pour éviter les accords barrés.</p>
<p>Avec un capo en case 2, tu joues tes formes habituelles (sol, la mineur, do), mais le son est plus aigu d’un ton, comme sur le disque. Rappel : quand une tab indique « capo 2 », le <strong>0</strong> désigne la case du capo, pas la corde à vide.</p>`],
        ['Palier 3 : quatre accords, les grands classiques', `<p>Quatre accords et une grille qui tourne en boucle : c’est le palier où tu commences à jouer des chansons que tout le monde reconnaît autour d’un feu.</p>
<ul><li><strong>Knockin’ on Heaven’s Door (Bob Dylan)</strong> : sol, ré, la mineur, puis sol, ré, do (G, D, Am / G, D, C). Il figure dans la plupart des sélections pour débutants que nous avons consultées. MusicRadar conseille un coup par temps, avec un double coup sur le quatrième.</li>
<li><strong>Stand By Me (Ben E. King)</strong> : sol, mi mineur, do, ré (G, Em, C, D), avec un capo en case 2 pour retrouver la tonalité du disque. Chaque accord dure longtemps : parfait pour travailler le rythme 2.</li>
<li><strong>Save Tonight (Eagle Eye Cherry)</strong> : la mineur, fa, do, sol (Am, F, C, G). Il y a un fa, mais pas besoin de le barrer : une version simplifiée sur quatre cordes suffit (index sur les cordes de si et de mi aigu à la case 1, majeur case 2 sur la corde de sol, annulaire case 3 sur la corde de ré).</li></ul>
<p>Objectif du palier : jouer un morceau entier, du début à la fin, en suivant l’enregistrement. Si les changements sont trop rapides, ralentis le morceau plutôt que de t’arrêter à chaque accord.</p>`],
        ['Palier 4 : tes premiers riffs', `<p>Un <strong>riff</strong> se joue note par note, sur une ou deux cordes. Pas d’accord à former : c’est une autre compétence, celle de la main gauche qui se déplace sur le manche et de la main droite qui vise la bonne corde.</p>
<ul><li><strong>Smoke on the Water (Deep Purple)</strong> : le riff le plus connu se joue sur les cordes de ré et de sol, dans les toutes premières cases du manche (de la corde à vide à la case 6). Pose deux doigts à plat sur les deux cordes à la même case.</li>
<li><strong>Come As You Are (Nirvana)</strong> : un riff en notes seules, dans le bas du manche, en accordage standard sur la plupart des tabs pour débutants. Plus long à mémoriser, mais très gratifiant.</li></ul>
<p>Pour les riffs, la tablature est indispensable : elle te dit exactement quelle corde et quelle case, ce que le nom des accords ne fait pas.</p>`],
        ['Changer d’accord plus vite : la méthode qui marche', `<p>« Je mets une à deux secondes pour changer d’accord, c’est normal ? » C’est la question qui revient le plus chez les débutants, par exemple sur le forum HGuitare. La réponse des guitaristes plus expérimentés est toujours la même : oui, c’est normal au début, et ça se règle avec de la régularité plutôt qu’avec de longues séances.</p>
<ul><li><strong>Isole le changement difficile.</strong> Ne joue pas tout le morceau : alterne seulement les deux accords qui te bloquent, par exemple sol vers la mineur.</li>
<li><strong>Utilise un métronome.</strong> Change d’accord tous les 4 temps à un tempo lent (60 battements par minute), puis tous les 2 temps, puis à chaque temps. Monte le tempo seulement quand c’est propre.</li>
<li><strong>Garde les doigts communs.</strong> Entre do et la mineur, l’index et le majeur ne bougent pas : seul l’annulaire se déplace.</li>
<li><strong>Ne t’arrête pas sur la main droite.</strong> Continue de gratter même si l’accord n’est pas prêt, quitte à jouer les cordes à vide. Le rythme compte plus qu’un accord parfait.</li>
<li><strong>Un peu tous les jours.</strong> Dix minutes quotidiennes valent mieux qu’une heure le dimanche.</li></ul>`],
        ['Et si ton morceau préféré n’est pas dans la liste ?', `<p>C’est le vrai problème : tu n’as pas appris la guitare pour jouer <em>Bad Moon Rising</em>, mais pour jouer <strong>la</strong> chanson que tu as en tête. Pour savoir si elle est à ta portée, applique les quatre critères du début : quels accords, à quelle vitesse ils changent, quel rythme, quel tempo.</p>
<p>Encore faut-il avoir une tab fiable. Celles qu’on trouve en ligne sont parfois fausses, sans rythme, ou n’existent pas pour une reprise ou un titre peu connu. Avec Tablurio, tu colles le lien YouTube, Spotify ou Deezer du morceau dans le <a href="/tablature-guitare">générateur de tablature guitare</a> et tu récupères la tab en une trentaine de secondes. Tu vois tout de suite s’il y a des barrés ou des changements rapides, tu peux suivre la tab pendant que le morceau joue et la ralentir, puis le travailler dans le mode Apprendre, où le micro t’écoute jouer. Le détail étape par étape est dans notre guide pour <a href="/apprendre/transformer-video-youtube-en-tablature">transformer une chanson YouTube en tablature</a>.</p>
<p>C’est une transcription automatique : vérifie les passages chargés à l’oreille. Et utilise-la pour des morceaux dont tu as le droit de te servir, pour apprendre et jouer chez toi.</p>`],
        ['Sources des grilles d’accords', `<p>Les accords et les capos indiqués ont été recoupés sur plusieurs sélections publiées, dont <a href="https://www.musicradar.com/how-to/beginner-guitar-songs" rel="nofollow noopener" target="_blank">MusicRadar</a> (Knockin’ on Heaven’s Door, Stand By Me, Save Tonight, Free Fallin’, What’s Up?) et <a href="https://www.fender.com/articles/how-to/10-easy-songs-to-learn-with-3-chords-or-less" rel="nofollow noopener" target="_blank">Fender</a> (Bad Moon Rising). Certaines tabs utilisent d’autres positions ou d’autres tonalités : fie-toi toujours à ton oreille et à l’enregistrement.</p>`],
      ],
      faq: [
        ['Quel est le morceau le plus facile à la guitare ?', 'A Horse with No Name d’America est souvent cité comme le tout premier morceau : deux accords simples, un tempo tranquille et un rythme régulier.'],
        ['Combien d’accords faut-il connaître pour jouer des chansons ?', 'Avec mi mineur, la mineur, do, sol et ré, tu peux déjà jouer beaucoup de chansons pop, rock et folk. Ajoute la et mi pour élargir encore le choix.'],
        ['Comment jouer un morceau avec un fa sans faire de barré ?', 'Utilise une version simplifiée du fa sur quatre cordes, ou un capo qui permet de jouer le morceau avec d’autres formes d’accords ouverts.'],
        ['Je mets plusieurs secondes à changer d’accord, c’est normal ?', 'Oui, au début. Travaille le changement difficile seul, lentement, avec un métronome, quelques minutes par jour, et accélère seulement quand le changement est propre.'],
        ['Comment savoir si une chanson est facile à jouer ?', 'Regarde quatre choses : les accords (ouverts ou barrés), la vitesse des changements, le rythme de la main droite et le tempo. Si tu n’as pas la tab, tu peux la générer à partir d’un lien YouTube, Spotify ou Deezer avec Tablurio.'],
      ],
      ctaTitle: 'La tab de ta chanson, pas celle d’une liste', ctaText: 'Colle ton lien sur tablurio.com et récupère ta tablature en 30 secondes. 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Générer ma tablature ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'easy-guitar-songs-for-beginners',
      title: 'Easy guitar songs for beginners, step by step | Tablurio',
      description: 'Easy guitar songs for beginners in 4 levels: the chords, the capo, the strumming pattern, and how to tell if the song you love is playable yet.',
      nav: 'Easy guitar songs for beginners',
      h1: 'Easy guitar songs <em>for beginners</em>',
      lead: 'Ten songs in four levels, with chords, capo and strumming. And, more useful: how to tell on your own whether the song stuck in your head is playable right now.',
      teaser: 'Ten songs in 4 levels, with chords, capo and strumming, plus a way to judge any song.',
      toc: 'Contents',
      body: [
        ['What makes a song easy (or not)', `<p>Lists of <strong>easy guitar songs for beginners</strong> all look alike, yet an “easy” song can still stop you cold for weeks. That’s because difficulty doesn’t come from how many chords there are. It comes from four specific things.</p>
<ul><li><strong>The chords themselves.</strong> E minor, A minor, D, G, C, A, E: these are open chords, no barre. A song that needs a barre F isn’t a beginner song, unless you know the workaround (coming up).</li>
<li><strong>How fast the chords change.</strong> Two chords that change every two bars is easy. Four chords changing on every beat, much less so.</li>
<li><strong>The strumming rhythm.</strong> One downstroke per beat, anyone can do it. Off-beat strumming takes practice.</li>
<li><strong>The tempo.</strong> A slow song gives your fingers time to land.</li></ul>
<p>Keep these four in mind: at the end, they’ll help you judge any song, not just the ones on this list.</p>`],
        ['Your starter kit: 7 open chords', `<p>Every song below uses these chords. Read them like a <a href="/en/learn/how-to-read-guitar-tabs">tab</a>: each column is a chord, numbers are frets, and <strong>x</strong> means don’t play that string.</p>
${tab(['e|--0---0---0---3---2---0---0--', 'B|--0---1---1---0---3---2---0--', 'G|--0---2---0---0---2---2---1--', 'D|--2---2---2---0---0---2---2--', 'A|--2---0---3---2---x---0---2--', 'E|--0---x---x---3---x---x---0--', '   Em  Am  C   G   D   A   E'])}
<p>Start with <strong>E minor (Em)</strong> and <strong>A minor (Am)</strong>: to go from one to the other, move your two fingers over by one string towards the treble side and add your index on the B string, fret 1. It’s the first chord change worth nailing.</p>`],
        ['Two strumming patterns to play everything', `<p>Tabs online often give you the chords without saying <strong>how</strong> to strum. Two patterns are enough to get started. Count “1 and 2 and 3 and 4 and” out loud; D = downstroke, U = upstroke:</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th></th><th>1</th><th>and</th><th>2</th><th>and</th><th>3</th><th>and</th><th>4</th><th>and</th></tr></thead><tbody>
<tr><td><strong>Pattern 1</strong></td><td>D</td><td></td><td>D</td><td></td><td>D</td><td></td><td>D</td><td></td></tr>
<tr><td><strong>Pattern 2</strong></td><td>D</td><td></td><td>D</td><td>U</td><td></td><td>U</td><td>D</td><td>U</td></tr>
</tbody></table></div>
<p>The trick with pattern 2: your hand never stops. It keeps moving down and up, and only hits the strings on the marked slots. On “3”, it swings past the strings without touching them.</p>`],
        ['Level 1: two chords to get going', `<p><strong>A Horse with No Name (America)</strong> is the classic first song: two chords, E minor and a simplified D shape (written D6add9/F# in some charts), and you keep some fingers in place between them. It’s also the song an experienced player recommends to a discouraged beginner on a French guitar forum, precisely because it only has two very simple chords.</p>
<p>Goal for this level: switch between the two chords without stopping, using pattern 1, for one full minute.</p>`],
        ['Level 2: three chords, no barre', `<p>Three chords are the backbone of a huge amount of pop, rock and folk. The four songs at this level only use open chords:</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Song</th><th>Chords</th><th>Capo</th></tr></thead><tbody>
<tr><td><strong>Three Little Birds</strong> (Bob Marley)</td><td>A, D, E</td><td>No</td></tr>
<tr><td><strong>Bad Moon Rising</strong> (Creedence Clearwater Revival)</td><td>D, A, G</td><td>No</td></tr>
<tr><td><strong>Free Fallin’</strong> (Tom Petty)</td><td>D, G, A</td><td>3rd fret</td></tr>
<tr><td><strong>What’s Up?</strong> (4 Non Blondes)</td><td>G, Am, C</td><td>2nd fret</td></tr>
</tbody></table></div>
<p>Start with <strong>Bad Moon Rising</strong> or <strong>Free Fallin’</strong>: same three chords, so practising one directly helps the other. Save <strong>What’s Up?</strong> for last: going from G to A minor means moving every finger.</p>`],
        ['The capo is your best friend', `<p>A <strong>capo</strong> clamps onto the neck and shortens all the strings at once. It lets you play in the key of the recording while keeping easy open-chord shapes. That’s the trick MusicRadar uses in its beginner picks: a capo to avoid barre chords.</p>
<p>With a capo on the 2nd fret, you play your usual shapes (G, A minor, C), but everything sounds a whole step higher, like on the record. Remember: when a tab says “capo 2”, a <strong>0</strong> means the capo fret, not the open string.</p>`],
        ['Level 3: four chords, the big classics', `<p>Four chords and a progression on repeat: this is where you start playing songs everyone around a campfire knows.</p>
<ul><li><strong>Knockin’ on Heaven’s Door (Bob Dylan)</strong>: G, D, Am, then G, D, C. It shows up in most of the beginner lists we checked. MusicRadar suggests one strum per beat, with a double strum on the fourth.</li>
<li><strong>Stand By Me (Ben E. King)</strong>: G, Em, C, D, with a capo on the 2nd fret to match the record. Each chord lasts a long time: perfect for practising pattern 2.</li>
<li><strong>Save Tonight (Eagle Eye Cherry)</strong>: Am, F, C, G. There’s an F, but no need to barre it: a simplified four-string version works (index on the B and high E strings at fret 1, middle finger on the G string at fret 2, ring finger on the D string at fret 3).</li></ul>
<p>Goal for this level: play a whole song, start to finish, along with the recording. If the changes are too fast, slow the song down rather than stopping at every chord.</p>`],
        ['Level 4: your first riffs', `<p>A <strong>riff</strong> is played note by note, on one or two strings. No chord shapes: it’s a different skill, your fretting hand moving along the neck and your picking hand finding the right string.</p>
<ul><li><strong>Smoke on the Water (Deep Purple)</strong>: the famous riff sits on the D and G strings, right at the bottom of the neck (open strings up to fret 6). Lay two fingers flat across both strings at the same fret.</li>
<li><strong>Come As You Are (Nirvana)</strong>: a single-note riff low on the neck, in standard tuning in most beginner tabs. Longer to memorise, but very rewarding.</li></ul>
<p>For riffs, tab is essential: it tells you exactly which string and fret, which chord names can’t.</p>`],
        ['Changing chords faster: what actually works', `<p>“It takes me one or two seconds to change chords, is that normal?” It’s the most common beginner question, for example on the French forum HGuitare. Experienced players always answer the same way: yes, it’s normal at first, and consistency fixes it better than long sessions.</p>
<ul><li><strong>Isolate the hard change.</strong> Don’t play the whole song: just switch back and forth between the two chords that trip you up, for example G to A minor.</li>
<li><strong>Use a metronome.</strong> Change chords every 4 beats at a slow tempo (60 beats per minute), then every 2 beats, then every beat. Only speed up when it’s clean.</li>
<li><strong>Keep shared fingers down.</strong> Between C and A minor, your index and middle fingers stay put: only the ring finger moves.</li>
<li><strong>Don’t stop strumming.</strong> Keep the strumming hand going even if the chord isn’t ready, even if that means hitting open strings. Rhythm matters more than a perfect chord.</li>
<li><strong>A little every day.</strong> Ten minutes a day beats an hour on Sunday.</li></ul>`],
        ['What if your favourite song isn’t on the list?', `<p>That’s the real issue: you didn’t pick up a guitar to play <em>Bad Moon Rising</em>, you picked it up to play <strong>that</strong> song. To know whether it’s within reach, use the four criteria from the start: which chords, how fast they change, what rhythm, what tempo.</p>
<p>You still need a reliable tab. The ones online are sometimes wrong, have no rhythm, or don’t exist at all for a cover or a lesser-known track. With Tablurio, you paste the song’s YouTube, Spotify or Deezer link into the <a href="/en/guitar-tab-generator">guitar tab generator</a> and get the tab in about thirty seconds. You see straight away whether there are barre chords or fast changes, you can follow the tab while the song plays and slow it down, then practise it in Learn mode, where the mic listens to you play. The step-by-step version is in our guide on <a href="/en/learn/youtube-to-guitar-tabs">turning a YouTube song into guitar tabs</a>.</p>
<p>It’s an automatic transcription, so check busy passages by ear. And use it for songs you have the right to use, to learn and play at home.</p>`],
        ['Chord chart sources', `<p>The chords and capo positions above were cross-checked against several published beginner lists, including <a href="https://www.musicradar.com/how-to/beginner-guitar-songs" rel="nofollow noopener" target="_blank">MusicRadar</a> (Knockin’ on Heaven’s Door, Stand By Me, Save Tonight, Free Fallin’, What’s Up?) and <a href="https://www.fender.com/articles/how-to/10-easy-songs-to-learn-with-3-chords-or-less" rel="nofollow noopener" target="_blank">Fender</a> (Bad Moon Rising). Some tabs use other positions or keys: always trust your ear and the recording.</p>`],
      ],
      faq: [
        ['What is the easiest song to play on guitar?', 'A Horse with No Name by America is often named as the very first song: two simple chords, a relaxed tempo and a steady rhythm.'],
        ['How many chords do I need to know to play songs?', 'With E minor, A minor, C, G and D you can already play lots of pop, rock and folk songs. Add A and E to widen the choice even more.'],
        ['How do I play a song with an F chord without a barre?', 'Use a simplified four-string F, or a capo that lets you play the song with other open-chord shapes.'],
        ['It takes me several seconds to change chords. Is that normal?', 'Yes, at first. Practise the hard change on its own, slowly, with a metronome, a few minutes a day, and only speed up once it’s clean.'],
        ['How can I tell if a song is easy to play?', 'Look at four things: the chords (open or barre), how fast they change, the strumming rhythm and the tempo. If you don’t have the tab, you can generate it from a YouTube, Spotify or Deezer link with Tablurio.'],
      ],
      ctaTitle: 'The tab of your song, not a list’s', ctaText: 'Paste your link on tablurio.com and get your tab in 30 seconds. 3 free 30-second previews.', ctaBtn: 'Generate my tab ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
  {
    id: 'relever-oreille',
    tools: ['tablature-guitare', 'partition-piano'],
    date: '2026-12-14',
    minutes: 9,
    fr: {
      slug: 'relever-un-morceau-a-l-oreille',
      title: 'Relever un morceau à l’oreille (et avec l’IA) | Tablurio',
      description: 'Relever un morceau à l’oreille en 5 étapes : structure, tonalité, basse, accords, mélodie. Les blocages fréquents, et ce que l’IA sait (ou pas) faire.',
      nav: 'Relever un morceau à l’oreille',
      h1: 'Relever un morceau à l’oreille <em>(et comment l’IA le fait)</em>',
      lead: 'Une méthode en cinq étapes pour passer de ce que tu entends à ce que tu joues, les blocages que rencontrent tous les musiciens, et la façon d’utiliser une transcription automatique sans perdre ton oreille.',
      teaser: 'La méthode en 5 étapes, les blocages fréquents, et comment combiner ton oreille et l’IA.',
      toc: 'Au sommaire',
      body: [
        ['Relever un morceau, ça veut dire quoi ?', `<p><strong>Relever un morceau à l’oreille</strong>, c’est retrouver sur ton instrument ce que tu entends dans l’enregistrement, puis le noter : une grille d’accords, une <a href="/apprendre/lire-une-tablature-guitare">tablature</a> ou une partition. Pas besoin d’oreille absolue pour ça. Ce qui compte, c’est l’oreille relative : reconnaître l’écart entre deux notes, et savoir si un accord « colle » ou non.</p>
<p>La règle qui change tout : on ne relève pas tout en même temps. On part du plus large (la structure) et on descend vers le plus fin (la mélodie, puis les détails). Chaque étape réduit le nombre de possibilités pour la suivante.</p>`],
        ['Avant de commencer : le bon morceau, le bon matériel', `<ul><li><strong>Un morceau simple pour débuter.</strong> Peu d’accords, un instrument bien en avant, un tempo modéré. Évite le solo de dix minutes pour ton premier relevé. Si tu cherches des idées, notre liste de <a href="/apprendre/morceaux-faciles-guitare-debutant">morceaux faciles à la guitare</a> est un bon point de départ.</li>
<li><strong>Un casque.</strong> Tu entends beaucoup mieux la basse et les parties discrètes qu’avec un haut-parleur de téléphone.</li>
<li><strong>De quoi ralentir sans changer la hauteur.</strong> Sur YouTube : ⚙️ puis <strong>Vitesse de lecture</strong>, à 0,75 ou 0,5. Les musiciens citent aussi des logiciels comme Transcribe! ou Reaper, qui permettent en plus de boucler un passage.</li>
<li><strong>Ton instrument accordé</strong>, et de quoi écrire. Une note pas notée est une note à rechercher demain.</li></ul>`],
        ['Étape 1 : écouter sans l’instrument', `<p>Pose la guitare, éloigne-toi du piano. Écoute le morceau en entier et repère sa <strong>structure</strong> : intro, couplet, refrain, pont. Compte combien de mesures dure chaque partie. Souvent, un couplet de 16 mesures n’est qu’une boucle de 4 mesures répétée : tu n’as pas 16 mesures à relever, tu en as 4.</p>
<p>Ensuite, <strong>chante ou fredonne</strong> la mélodie, ou le riff. C’est l’un des conseils qui reviennent le plus chez les musiciens qui relèvent régulièrement, sur les forums comme sur Reddit : tant que tu ne peux pas fredonner un passage, tu ne pourras pas le retrouver sur le manche ou le clavier. Et peu importe si tu chantes faux : l’idée est de mémoriser la forme de la mélodie (ça monte, ça descend, ça saute), pas de faire un concert.</p>`],
        ['Étape 2 : trouver la tonalité', `<p>La <strong>tonalité</strong>, c’est la « maison » du morceau : la note sur laquelle tout semble se poser, souvent à la fin d’un refrain ou du morceau. Fredonne cette note de repos, puis cherche-la sur ton instrument, une corde ou une octave à la fois, jusqu’à ce que ta note et celle de l’enregistrement se fondent.</p>
<p>Il reste à savoir si c’est <strong>majeur ou mineur</strong>. Joue l’accord majeur sur cette note, puis l’accord mineur, par-dessus l’enregistrement. Celui qui sonne « juste » donne la réponse. La différence tient à une seule note, la tierce : do-mi-sol pour do majeur, do-mi♭-sol pour do mineur.</p>`],
        ['Étape 3 : suivre la basse pour trouver les accords', `<p>La basse est ta meilleure alliée. Dans la plupart des morceaux pop, rock et folk, elle joue la <strong>note fondamentale</strong> de l’accord sur le premier temps. Au piano, c’est ce que joue souvent la main gauche. Relève d’abord ces notes graves, une par changement d’accord : tu obtiens le squelette de la grille.</p>
<p>Puis, pour chaque note de basse, teste l’accord majeur et l’accord mineur. Et pour gagner du temps, sers-toi de la tonalité : dans une tonalité majeure, six accords reviennent la plupart du temps.</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Tonalité</th><th>I</th><th>ii</th><th>iii</th><th>IV</th><th>V</th><th>vi</th></tr></thead><tbody>
<tr><td><strong>Do (C)</strong></td><td>C</td><td>Dm</td><td>Em</td><td>F</td><td>G</td><td>Am</td></tr>
<tr><td><strong>Sol (G)</strong></td><td>G</td><td>Am</td><td>Bm</td><td>C</td><td>D</td><td>Em</td></tr>
<tr><td><strong>Ré (D)</strong></td><td>D</td><td>Em</td><td>F#m</td><td>G</td><td>A</td><td>Bm</td></tr>
<tr><td><strong>La (A)</strong></td><td>A</td><td>Bm</td><td>C#m</td><td>D</td><td>E</td><td>F#m</td></tr>
<tr><td><strong>Mi (E)</strong></td><td>E</td><td>F#m</td><td>G#m</td><td>A</td><td>B</td><td>C#m</td></tr>
</tbody></table></div>
<p>Exemple : si ton morceau est en sol majeur et que la basse descend sur un mi, l’accord a de grandes chances d’être mi mineur (Em). C’est une piste, pas une loi : vérifie toujours en jouant par-dessus l’enregistrement. Si un accord ne colle à rien dans le tableau, c’est peut-être un emprunt ou une modulation, et c’est normal.</p>`],
        ['Étape 4 : la mélodie ou le riff, note par note', `<p>Une fois la grille trouvée, la mélodie devient plus facile : la plupart de ses notes appartiennent aux accords ou à la gamme de la tonalité. Travaille <strong>phrase par phrase</strong>, en boucle, au ralenti si besoin. Trouve la première note, puis demande-toi pour chaque note suivante : ça monte ou ça descend ? Un peu ou beaucoup ?</p>
<p>Un bon premier exercice, proposé aux débutants dans un fil de r/Guitar : le riff de <strong>Seven Nation Army</strong> (The White Stripes). Sept notes, jouables sur une seule corde comme dans beaucoup de tabs : mi, mi, sol, mi, ré, do, si.</p>
${tab(['e|------------------------------', 'B|------------------------------', 'G|------------------------------', 'D|------------------------------', 'A|--7---7--10---7---5---3---2---', 'E|------------------------------'])}
<p>Essaie de le retrouver seul avant de regarder la tab. Commencer une mélodie sur une seule corde est un vrai conseil de méthode : tu n’as qu’une question à te poser (quelle case ?) au lieu de deux (quelle corde, quelle case ?). Et ne cherche pas à tout relever d’un coup : trois ou quatre notes justes par séance, c’est déjà un progrès.</p>`],
        ['Étape 5 : vérifier, puis ajouter les détails', `<p>Joue ton relevé <strong>en même temps que l’enregistrement</strong>, à vitesse réduite puis normale. Une fausse note s’entend tout de suite quand tu joues ensemble, beaucoup mieux qu’en jouant seul.</p>
<p>Quand c’est juste, ajoute les détails : le rythme exact de la main droite, les glissés, les tirés, les notes fantômes. C’est aussi le moment de comparer avec une tab existante si tu en trouves une : pas pour recopier, mais pour voir où vous divergez, et qui a raison.</p>`],
        ['Ce qui bloque le plus souvent (et quoi faire)', `<p>En lisant les discussions de musiciens sur OnlyBass, Reddit ou la communauté JustinGuitar, ce sont toujours les mêmes blocages qui reviennent.</p>
<ul><li><strong>« Je reconnais un la alors que c’est un mi. »</strong> Confondre deux notes qui sonnent bien ensemble, c’est très courant : elles sont consonantes, donc l’erreur « ne sonne pas faux ». Mets l’enregistrement en pause juste après la note, fredonne-la, puis joue la tienne seule : une note isolée se compare bien plus facilement qu’au milieu du mélange. Teste aussi la note de basse en dessous : elle t’aide à situer la mélodie.</li>
<li><strong>« La guitare est noyée sous la voix et la batterie. »</strong> Cherche une version live, acoustique ou une reprise où l’instrument est plus en avant. Certains musiciens utilisent aussi un séparateur de pistes, comme Moises, pour isoler l’instrument.</li>
<li><strong>« Il se passe trop de choses en même temps. »</strong> Reviens à l’ordre des étapes : structure, basse, accords, puis mélodie. Une couche à la fois.</li>
<li><strong>« Je chante faux, je n’y arriverai pas. »</strong> Fredonner intérieurement fonctionne aussi. Et l’oreille se travaille : quelques minutes d’exercices par jour font plus qu’une longue séance de temps en temps.</li>
<li><strong>« Au bout d’un moment, je n’entends plus rien. »</strong> L’oreille fatigue. Fais des pauses, et reprends le lendemain : ce qui semblait impossible devient souvent évident.</li></ul>`],
        ['Comment l’IA relève un morceau', `<p>Ce que tu fais à l’oreille porte un nom en recherche : la <strong>transcription musicale automatique</strong>, définie comme le fait de convertir un signal sonore en notation musicale (partition, fichier MIDI…). Un outil de transcription fait, en gros, les mêmes étapes que toi : il analyse l’audio, estime quelles notes sonnent à chaque instant, quand elles commencent et finissent, puis il écrit le résultat en tablature ou en partition.</p>
<p>Et il bute sur les mêmes difficultés. Dans un enregistrement, plusieurs instruments jouent en même temps, et leurs harmoniques se chevauchent : une note peut être prise pour une autre, souvent à l’octave près, exactement comme ton « la pris pour un mi ». Un tutoriel de référence présenté à la conférence ISMIR en 2015 la décrivait d’ailleurs comme un problème fondamental et encore ouvert de la recherche musicale.</p>
<p>Conséquence pratique : une transcription automatique est un <strong>premier jet très rapide</strong>, pas une vérité. Elle te fait gagner les heures de défrichage, mais ton oreille reste l’arbitre final.</p>`],
        ['Ton oreille + l’IA : la méthode combinée', `<p>Tu n’as pas à choisir entre les deux. Voici comment les combiner pour apprendre plus vite sans perdre l’exercice d’oreille :</p>
<ol><li><strong>Fais l’étape 1 toi-même</strong> : écoute, repère la structure, fredonne. C’est là que ton oreille travaille le plus.</li>
<li><strong>Génère un premier jet</strong> : colle le lien YouTube, Spotify ou Deezer du morceau dans le <a href="/tablature-guitare">générateur de tablature guitare</a> ou l’outil <a href="/partition-piano">partition piano</a> de Tablurio. Tu récupères la tab ou la partition en une trentaine de secondes, et plusieurs versions générées que tu peux comparer.</li>
<li><strong>Vérifie passage par passage</strong>, comme à l’étape 5 : joue en même temps que le morceau, ralentis si besoin. Là où ça ne colle pas, corrige à l’oreille. Chaque correction est un vrai exercice de relevé, ciblé sur le passage difficile.</li>
<li><strong>Apprends-le</strong> dans le mode Apprendre, étape par étape, avec le micro qui t’écoute jouer.</li></ol>
<p>Le détail pas à pas pour une vidéo est dans notre guide pour <a href="/apprendre/transformer-video-youtube-en-tablature">transformer une chanson YouTube en tablature</a>. Et pour un usage personnel, tiens-t’en aux morceaux dont tu as le droit de te servir, pour apprendre et jouer chez toi.</p>`],
        ['Sources', `<p>Définition et difficultés de la transcription automatique : Emmanouil Benetos et Zhiyao Duan, <a href="https://c4dm.eecs.qmul.ac.uk/static/AMT_tutorial_ISMIR_2015-7dc35d8c1c4423e89fd51523d4331739.pdf" rel="nofollow noopener" target="_blank">tutoriel « Automatic Music Transcription », conférence ISMIR 2015</a>. Questions et conseils de musiciens : fil <a href="https://onlybass.com/topic/111162-morceau-%C3%A0-relever-pour-oreille-d%C3%A9butante/" rel="nofollow noopener" target="_blank">« Morceau à relever pour oreille débutante » sur OnlyBass</a>, fil « step-by-step guide to learning songs by ear » sur r/Guitar (2016) et fil <a href="https://community.justinguitar.com/t/4-easy-steps-to-transcribing-songs-for-beginners/4161" rel="nofollow noopener" target="_blank">« 4 Easy Steps to Transcribing Songs » de la communauté JustinGuitar</a>.</p>`],
      ],
      faq: [
        ['Faut-il l’oreille absolue pour relever un morceau ?', 'Non. L’oreille relative suffit : reconnaître l’écart entre deux notes et entendre si un accord colle avec l’enregistrement. Elle se travaille avec de la pratique régulière.'],
        ['Par quoi commencer pour relever un morceau à l’oreille ?', 'Par la structure et la mélodie fredonnée, sans instrument. Puis la tonalité, la basse, les accords, et seulement à la fin la mélodie note par note et les détails.'],
        ['Comment ralentir un morceau sans changer la hauteur ?', 'Sur YouTube, ouvre ⚙️ puis Vitesse de lecture et choisis 0,75 ou 0,5. Des logiciels comme Transcribe! ou Reaper permettent aussi de ralentir et de boucler un passage.'],
        ['Quel morceau relever en premier ?', 'Un riff court sur une seule corde, comme Seven Nation Army des White Stripes, ou une chanson à trois ou quatre accords avec un instrument bien en avant, comme Knockin’ on Heaven’s Door.'],
        ['L’IA peut-elle relever un morceau à ma place ?', 'Elle donne un premier jet en quelques secondes, utile pour gagner du temps. Mais la transcription automatique reste imparfaite sur la musique à plusieurs instruments : vérifie toujours le résultat à l’oreille.'],
      ],
      ctaTitle: 'Un premier jet en 30 secondes, ton oreille pour le reste', ctaText: 'Colle ton lien sur tablurio.com et récupère ta tablature en 30 secondes. 3 aperçus gratuits de 30 secondes.', ctaBtn: 'Générer ma tablature ↗', ctaHref: '/tablature-guitare',
    },
    en: {
      slug: 'learn-songs-by-ear',
      title: 'How to learn songs by ear (and how AI does it) | Tablurio',
      description: 'Learn songs by ear in 5 steps: structure, key, bass, chords, melody. The usual sticking points, and what AI transcription can and can’t do.',
      nav: 'Learn songs by ear',
      h1: 'How to learn songs by ear <em>(and how AI does it)</em>',
      lead: 'A five-step method to get from what you hear to what you play, the sticking points every musician hits, and how to use automatic transcription without losing your ear.',
      teaser: 'The 5-step method, the usual sticking points, and how to combine your ear with AI.',
      toc: 'Contents',
      body: [
        ['What learning a song by ear actually means', `<p>To <strong>learn a song by ear</strong> is to find on your instrument what you hear on the recording, then write it down: a chord chart, a <a href="/en/learn/how-to-read-guitar-tabs">tab</a> or sheet music. You don’t need perfect pitch. What matters is relative pitch: hearing the distance between two notes, and whether a chord fits or not.</p>
<p>The rule that changes everything: don’t try to work out everything at once. Start wide (the structure) and zoom in (the melody, then the details). Each step narrows down the options for the next one.</p>`],
        ['Before you start: the right song, the right setup', `<ul><li><strong>A simple song to begin with.</strong> Few chords, a clearly audible instrument, a moderate tempo. Skip the ten-minute solo for your first one. For ideas, our list of <a href="/en/learn/easy-guitar-songs-for-beginners">easy guitar songs for beginners</a> is a good place to start.</li>
<li><strong>Headphones.</strong> You’ll hear the bass and quieter parts far better than through a phone speaker.</li>
<li><strong>A way to slow down without changing the pitch.</strong> On YouTube: ⚙️ then <strong>Playback speed</strong>, at 0.75 or 0.5. Musicians also mention software like Transcribe! or Reaper, which also let you loop a passage.</li>
<li><strong>A tuned instrument</strong>, and something to write with. A note you didn’t write down is a note you’ll be hunting for again tomorrow.</li></ul>`],
        ['Step 1: listen without your instrument', `<p>Put the guitar down, step away from the piano. Listen to the whole song and map out its <strong>structure</strong>: intro, verse, chorus, bridge. Count how many bars each part lasts. A 16-bar verse is often just a 4-bar loop played four times: you don’t have 16 bars to work out, you have 4.</p>
<p>Then <strong>sing or hum</strong> the melody or the riff. It’s one of the tips experienced players give most, on forums and on Reddit alike: if you can’t hum a passage, you won’t find it on the fretboard or the keyboard. Don’t worry if you sing out of tune: the point is to memorise the shape of the melody (up, down, a jump), not to perform it.</p>`],
        ['Step 2: find the key', `<p>The <strong>key</strong> is the song’s “home”: the note everything seems to settle on, often at the end of a chorus or of the song. Hum that resting note, then look for it on your instrument, one string or one octave at a time, until your note blends with the recording.</p>
<p>Next, <strong>major or minor</strong>? Play the major chord on that note, then the minor chord, along with the recording. The one that sounds right is your answer. The difference comes down to one note, the third: C-E-G for C major, C-E♭-G for C minor.</p>`],
        ['Step 3: follow the bass to find the chords', `<p>The bass is your best friend. In most pop, rock and folk songs, it plays the chord’s <strong>root note</strong> on the first beat. On piano, that’s often what the left hand plays. Work out those low notes first, one per chord change: that gives you the skeleton of the progression.</p>
<p>Then, for each bass note, try the major chord and the minor chord. To save time, use the key: in a major key, six chords show up most of the time.</p>
<div class="sp-table-wrap"><table class="sp-table"><thead><tr><th>Key</th><th>I</th><th>ii</th><th>iii</th><th>IV</th><th>V</th><th>vi</th></tr></thead><tbody>
<tr><td><strong>C</strong></td><td>C</td><td>Dm</td><td>Em</td><td>F</td><td>G</td><td>Am</td></tr>
<tr><td><strong>G</strong></td><td>G</td><td>Am</td><td>Bm</td><td>C</td><td>D</td><td>Em</td></tr>
<tr><td><strong>D</strong></td><td>D</td><td>Em</td><td>F#m</td><td>G</td><td>A</td><td>Bm</td></tr>
<tr><td><strong>A</strong></td><td>A</td><td>Bm</td><td>C#m</td><td>D</td><td>E</td><td>F#m</td></tr>
<tr><td><strong>E</strong></td><td>E</td><td>F#m</td><td>G#m</td><td>A</td><td>B</td><td>C#m</td></tr>
</tbody></table></div>
<p>Example: if your song is in G major and the bass drops to an E, the chord is very likely E minor (Em). It’s a lead, not a law: always check by playing along. If a chord fits nothing in the table, it may be borrowed or the song may change key, and that’s normal.</p>`],
        ['Step 4: the melody or riff, note by note', `<p>Once you have the chords, the melody gets easier: most of its notes belong to the chords or to the key’s scale. Work <strong>phrase by phrase</strong>, on a loop, slowed down if needed. Find the first note, then for every next note ask: up or down? A little or a lot?</p>
<p>A good first exercise, suggested to beginners in an r/Guitar thread: the <strong>Seven Nation Army</strong> riff (The White Stripes). Seven notes, playable on one string as in many tabs: E, E, G, E, D, C, B.</p>
${tab(['e|------------------------------', 'B|------------------------------', 'G|------------------------------', 'D|------------------------------', 'A|--7---7--10---7---5---3---2---', 'E|------------------------------'])}
<p>Try to find it on your own before looking at the tab. Starting a melody on a single string is a real method tip: you only have one question to answer (which fret?) instead of two (which string, which fret?). And don’t try to get it all at once: three or four correct notes per session is already progress.</p>`],
        ['Step 5: check it, then add the details', `<p>Play what you’ve worked out <strong>along with the recording</strong>, slowed down and then at full speed. A wrong note jumps out when you play together, much more than when you play alone.</p>
<p>Once it’s right, add the details: the exact strumming rhythm, slides, bends, ghost notes. It’s also the moment to compare with an existing tab if you find one: not to copy it, but to see where you differ, and who’s right.</p>`],
        ['The usual sticking points (and what to do)', `<p>Read musicians’ threads on Reddit, the JustinGuitar community or bass forums, and the same problems keep coming up.</p>
<ul><li><strong>“I hear an A when it’s actually an E.”</strong> Mixing up two notes that sound good together is very common: they’re consonant, so the mistake doesn’t sound wrong. Pause the recording right after the note, hum it, then play yours on its own: a single note is far easier to compare than one buried in the mix. Check the bass note underneath too: it helps you place the melody.</li>
<li><strong>“The guitar is buried under the vocals and drums.”</strong> Look for a live, acoustic or cover version where the instrument is clearer. Some musicians also use a stem separator, such as Moises, to isolate the instrument.</li>
<li><strong>“There’s just so much going on.”</strong> Go back to the order of the steps: structure, bass, chords, then melody. One layer at a time.</li>
<li><strong>“I can’t sing in tune, I’ll never manage.”</strong> Humming in your head works too. And ears can be trained: a few minutes of practice a day does more than an occasional long session.</li>
<li><strong>“After a while, I can’t hear anything any more.”</strong> Ears get tired. Take breaks and come back the next day: what felt impossible often becomes obvious.</li></ul>`],
        ['How AI learns a song', `<p>What you do by ear has a name in research: <strong>automatic music transcription</strong>, defined as converting a sound recording into some form of music notation (sheet music, a MIDI file…). A transcription tool goes through roughly the same steps as you: it analyses the audio, estimates which notes sound at each moment, when they start and stop, then writes the result as tab or sheet music.</p>
<p>And it struggles with the same things. In a recording, several instruments play at once and their harmonics overlap: one note can be mistaken for another, often by an octave, just like your “A heard as an E”. A reference tutorial given at the ISMIR conference in 2015 described it as a fundamental and still open problem in music research.</p>
<p>In practice, automatic transcription is a <strong>very fast first draft</strong>, not the final word. It saves you hours of groundwork, but your ear stays the judge.</p>`],
        ['Your ear + AI: the combined method', `<p>You don’t have to choose. Here’s how to combine them to learn faster without skipping the ear training:</p>
<ol><li><strong>Do step 1 yourself</strong>: listen, map the structure, hum. That’s where your ear works hardest.</li>
<li><strong>Generate a first draft</strong>: paste the song’s YouTube, Spotify or Deezer link into Tablurio’s <a href="/en/guitar-tab-generator">guitar tab generator</a> or <a href="/en/piano-sheet-music">piano sheet music</a> tool. You get the tab or sheet music in about thirty seconds, with several generated versions to compare.</li>
<li><strong>Check it passage by passage</strong>, as in step 5: play along, slow down if needed. Where it doesn’t match, fix it by ear. Every fix is a real, targeted ear-training exercise on the tricky part.</li>
<li><strong>Learn it</strong> in Learn mode, step by step, with the mic listening to you play.</li></ol>
<p>The step-by-step version for a video is in our guide on <a href="/en/learn/youtube-to-guitar-tabs">turning a YouTube song into guitar tabs</a>. And stick to songs you have the right to use, to learn and play at home.</p>`],
        ['Sources', `<p>Definition and challenges of automatic transcription: Emmanouil Benetos and Zhiyao Duan, <a href="https://c4dm.eecs.qmul.ac.uk/static/AMT_tutorial_ISMIR_2015-7dc35d8c1c4423e89fd51523d4331739.pdf" rel="nofollow noopener" target="_blank">“Automatic Music Transcription” tutorial, ISMIR 2015</a>. Musicians’ questions and tips: the “step-by-step guide to learning songs by ear” thread on r/Guitar (2016), the <a href="https://community.justinguitar.com/t/4-easy-steps-to-transcribing-songs-for-beginners/4161" rel="nofollow noopener" target="_blank">“4 Easy Steps to Transcribing Songs” thread in the JustinGuitar community</a> and a <a href="https://onlybass.com/topic/111162-morceau-%C3%A0-relever-pour-oreille-d%C3%A9butante/" rel="nofollow noopener" target="_blank">thread on the French bass forum OnlyBass</a>.</p>`],
      ],
      faq: [
        ['Do I need perfect pitch to learn songs by ear?', 'No. Relative pitch is enough: hearing the distance between two notes and whether a chord fits the recording. It improves with regular practice.'],
        ['Where do I start when learning a song by ear?', 'With the structure and humming the melody, no instrument. Then the key, the bass, the chords, and only at the end the melody note by note and the details.'],
        ['How do I slow a song down without changing the pitch?', 'On YouTube, open ⚙️ then Playback speed and pick 0.75 or 0.5. Software like Transcribe! or Reaper can also slow down and loop a passage.'],
        ['What song should I learn by ear first?', 'A short single-string riff, like Seven Nation Army by The White Stripes, or a three- or four-chord song with a clear instrument, like Knockin’ on Heaven’s Door.'],
        ['Can AI learn a song by ear for me?', 'It gives you a first draft in seconds, which saves time. But automatic transcription is still imperfect on music with several instruments: always check the result by ear.'],
      ],
      ctaTitle: 'A first draft in 30 seconds, your ear for the rest', ctaText: 'Paste your link on tablurio.com and get your tab in 30 seconds. 3 free 30-second previews.', ctaBtn: 'Generate my tab ↗', ctaHref: '/en/guitar-tab-generator',
    },
  },
];
