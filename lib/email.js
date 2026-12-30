'use strict';
/**
 * Transactional emails through Resend (https://resend.com).
 * Needs RESEND_API_KEY and EMAIL_FROM (e.g. "Tablurio <bonjour@tablurio.com>").
 * Without them nothing is sent and the features that depend on email step aside.
 */
const SITE=()=>(process.env.SITE_URL||'https://tablurio.com').replace(/\/$/,'');

function emailEnabled(){
  return Boolean(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM);
}

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** The branded layout shared by every email. body: trusted HTML built by the templates below. */
/** Interface language chosen on the site (cookie set by assets/i18n.js): 'en' or 'fr'. */
function langOf(req){
  const raw=String(req?.headers?.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('tablurio_lang='));
  return raw&&raw.slice(14)==='en'?'en':'fr';
}

/** Visitor country from Vercel's header (ISO code, upper case) or ''. */
function countryOf(req){
  return String(req?.headers?.['x-vercel-ip-country']||'').slice(0,2).toUpperCase();
}
/** Whether the language was chosen on the site (the cookie only exists then, or on /en pages). */
const langChosen=req=>/(^|;\s*)tablurio_lang=/.test(String(req?.headers?.cookie||''));

// French-speaking countries and territories.
const FRANCOPHONE=new Set(['FR','BE','CH','LU','MC','RE','GP','MQ','GF','YT','PM','BL','MF','NC','PF','WF',
  'SN','CI','ML','BF','NE','TG','BJ','GN','CM','GA','CG','CD','CF','TD','DJ','KM','MG','BI','RW','SC','HT','MA','DZ','TN','MU','VU']);

/**
 * Language of the emails, from the country and the language used on the site:
 *  - French-speaking country and French interface → French; other country and English interface → English;
 *  - the two disagree: the language the person chose on the site wins;
 *  - no language chosen (French by default): the country decides.
 */
function emailLang({lang,lang_chosen,country}={}){
  const code=String(country||'').toUpperCase();
  const known=/^[A-Z]{2}$/.test(code)&&code!=='XX';
  if(lang_chosen&&(lang==='en'||lang==='fr'))return lang;
  if(known)return FRANCOPHONE.has(code)?'fr':'en';
  return lang==='en'?'en':'fr';
}

function layout({title,body,button,lang,unsubscribe}){
  const en=lang==='en';
  return `<!doctype html><html lang="${en?'en':'fr'}"><body style="margin:0;background:#f6f4fb;font-family:Inter,-apple-system,Segoe UI,Arial,sans-serif;color:#1e1533">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #ebe5f5;border-radius:18px">
<tr><td style="padding:26px 28px 8px;font-size:18px;font-weight:800;letter-spacing:-.02em">tablurio<span style="color:#6d3ddc">.com</span></td></tr>
<tr><td style="padding:8px 28px 4px"><h1 style="margin:0 0 10px;font-size:22px;line-height:1.25;letter-spacing:-.03em">${esc(title)}</h1>${body}</td></tr>
${button?`<tr><td style="padding:10px 28px 4px"><a href="${esc(button.url)}" style="display:inline-block;background:#6d3ddc;color:#fff;text-decoration:none;font-weight:750;padding:13px 20px;border-radius:12px">${esc(button.label)}</a></td></tr>`:''}
<tr><td style="padding:22px 28px 26px;color:#8a7fa1;font-size:12px;line-height:1.5">${en?'You are receiving this email because a Tablurio account uses this address.':'Tu reçois cet email parce qu’un compte Tablurio utilise cette adresse.'}${unsubscribe?`<br><a href="${esc(unsubscribe)}" style="color:#8a7fa1">${en?'Stop these reminder emails':'Ne plus recevoir ces emails de relance'}</a>`:''}<br>Tablurio · <a href="${SITE()}" style="color:#8a7fa1">tablurio.com</a></td></tr>
</table></td></tr></table></body></html>`;
}
const para=text=>`<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#4b4163">${esc(text)}</p>`;
const codeBox=code=>`<p style="margin:6px 0 16px;font-size:32px;font-weight:800;letter-spacing:.28em;color:#1e1533">${esc(code)}</p>`;

// Follow-ups (lib/nudges.js). d: {name,title,url,pricing,unsubscribe}
const hi=(d,en)=>d.name?(en?`Hi ${d.name},`:`Salut ${d.name},`):(en?'Hi,':'Salut,');
const NUDGES_FR={
  feedback_offer:d=>({subject:'Un mois de Starter offert contre ton avis 🎸',html:layout({title:'Ton avis contre un mois de Starter',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para('Tu as essayé Tablurio pour transformer un morceau en partition ou en tablature. Merci !')+para('On améliore l’outil à partir de ce que vivent les musiciens qui l’utilisent. On a donc besoin de ton avis honnête, même (surtout) si quelque chose ne t’a pas plu.')+para('Réponds à 6 questions (3 minutes) et on t’offre un mois de Starter : un morceau complet par jour, sur n’importe quel lien YouTube, Spotify ou Deezer.')+para('Ton mois est activé dès que tu valides tes réponses, sans carte bancaire.')+para('Merci, Tanguy, fondateur de Tablurio'),
    button:{label:'Donner mon avis',url:d.url}}),text:`Un mois de Starter offert contre ton avis (6 questions, 3 minutes) : ${d.url}`}),
  nudge_starter_ready:d=>({subject:'Ton prochain morceau entier est disponible 🎸',html:layout({title:'Ton morceau du jour t’attend',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para('Ça fait 24 heures depuis ton dernier morceau entier : tu peux en générer un nouveau dès maintenant, avec ton offre Starter.')+para('Colle le lien du prochain morceau que tu veux apprendre.'),
    button:{label:'Générer mon prochain morceau',url:d.url}}),text:`Ton prochain morceau entier est disponible : ${d.url}`}),
  nudge_unlock:d=>{const song=d.title?`« ${d.title} »`:'ton morceau';return {subject:`Ta partition de ${song} t’attend, la suite est prête`,html:layout({title:d.title?`${song} t’attend en entier`:'Ton morceau t’attend en entier',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para(`Tu as lancé l’aperçu de ${song}. La suite est prête à être générée : toute la partition, de la première à la dernière note, avec les exports PDF, MIDI et MusicXML.`)+para('Avec l’offre Starter, tu as un morceau entier toutes les 24 heures.'),
    button:{label:'Jouer le morceau en entier',url:d.url}}),text:`Ta partition de ${song} t’attend, la suite est prête : ${d.url}`};},
  nudge_limit:d=>({subject:'Tes aperçus gratuits sont terminés — la suite ?',html:layout({title:'Passe aux morceaux entiers',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para('Tu as utilisé tes aperçus gratuits de 30 secondes. Pour continuer, l’offre Starter te donne un morceau entier toutes les 24 heures, et le Pro des morceaux entiers sans limite quotidienne.')+para('Tous les instruments, la voix isolée et les exports PDF, MIDI et MusicXML sont inclus.'),
    button:{label:'Voir les offres',url:d.pricing}}),text:`Tes aperçus gratuits sont terminés. Les offres : ${d.pricing}`}),
  nudge_first:d=>({subject:'Ta première partition en 3 clics 🎶',html:layout({title:'Quel morceau veux-tu jouer ?',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para('Ton compte est prêt, mais tu n’as pas encore lancé de partition. Colle un lien YouTube, Spotify ou Deezer, choisis ton instrument, et l’aperçu est prêt en quelques instants.')+para('Tu as des aperçus gratuits pour essayer.'),
    button:{label:'Créer ma première partition',url:d.url}}),text:`Crée ta première partition : ${d.url}`}),
  nudge_winback:d=>({subject:'Un nouveau morceau à apprendre ?',html:layout({title:'Ça fait un moment !',unsubscribe:d.unsubscribe,
    body:para(hi(d))+para('Tu n’es pas revenu sur Tablurio depuis deux semaines. Un morceau te trotte dans la tête ? Colle son lien, et tu as sa partition ou sa tablature en quelques instants.'),
    button:{label:'Transcrire un morceau',url:d.url}}),text:`Un nouveau morceau à apprendre ? ${d.url}`})
};
const NUDGES_EN={
  feedback_offer:d=>({subject:'A free month of Starter for your feedback 🎸',html:layout({lang:'en',title:'Your feedback for a month of Starter',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para('You tried Tablurio to turn a song into sheet music or tabs. Thank you!')+para('We improve the tool based on what the musicians who use it actually experience. So we need your honest feedback, even (especially) if something didn’t work for you.')+para('Answer 6 questions (3 minutes) and we’ll give you a month of Starter: one full song a day, from any YouTube, Spotify or Deezer link.')+para('Your month is activated as soon as you submit your answers, no credit card needed.')+para('Thanks, Tanguy, founder of Tablurio'),
    button:{label:'Give my feedback',url:d.url}}),text:`A free month of Starter for your feedback (6 questions, 3 minutes): ${d.url}`}),
  nudge_starter_ready:d=>({subject:'Your next full song is available 🎸',html:layout({lang:'en',title:'Your song of the day is waiting',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para('It’s been 24 hours since your last full song: you can generate a new one right now with your Starter plan.')+para('Paste the link of the next song you want to learn.'),
    button:{label:'Generate my next song',url:d.url}}),text:`Your next full song is available: ${d.url}`}),
  nudge_unlock:d=>{const song=d.title?`“${d.title}”`:'your song';return {subject:`Your sheet music for ${song} is waiting, the rest is ready`,html:layout({lang:'en',title:d.title?`${song} is waiting in full`:'Your song is waiting in full',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para(`You started the preview of ${song}. The rest is ready to be generated: the whole score, from the first note to the last, with PDF, MIDI and MusicXML exports.`)+para('With the Starter plan, you get one full song every 24 hours.'),
    button:{label:'Play the whole song',url:d.url}}),text:`Your sheet music for ${song} is waiting, the rest is ready: ${d.url}`};},
  nudge_limit:d=>({subject:'Your free previews are used up — what’s next?',html:layout({lang:'en',title:'Move on to full songs',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para('You’ve used your free 30-second previews. To keep going, Starter gives you one full song every 24 hours, and Pro gives you full songs with no daily limit.')+para('All instruments, isolated vocals and PDF, MIDI and MusicXML exports are included.'),
    button:{label:'See the plans',url:d.pricing}}),text:`Your free previews are used up. Plans: ${d.pricing}`}),
  nudge_first:d=>({subject:'Your first sheet music in 3 clicks 🎶',html:layout({lang:'en',title:'Which song do you want to play?',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para('Your account is ready, but you haven’t made any sheet music yet. Paste a YouTube, Spotify or Deezer link, pick your instrument, and the preview is ready in moments.')+para('You have free previews to try it.'),
    button:{label:'Create my first sheet music',url:d.url}}),text:`Create your first sheet music: ${d.url}`}),
  nudge_winback:d=>({subject:'A new song to learn?',html:layout({lang:'en',title:'It’s been a while!',unsubscribe:d.unsubscribe,
    body:para(hi(d,true))+para('You haven’t been back to Tablurio for two weeks. Got a song stuck in your head? Paste its link and get the sheet music or tab in moments.'),
    button:{label:'Transcribe a song',url:d.url}}),text:`A new song to learn? ${d.url}`})
};

const TEMPLATES_EN={
  ...NUDGES_EN,
  signin:({code})=>({subject:`${code} — your Tablurio sign-in code`,html:layout({lang:'en',title:'Sign in to Tablurio',
    body:para('Enter this code to access your account:')+codeBox(code)+para('This code is valid for 15 minutes and can only be used once. If you did not request it, ignore this email. Never share your code.')}),
    text:`Your Tablurio sign-in code: ${code} (valid for 15 minutes). Never share this code.`}),
  verify:({code})=>({subject:`${code} — your Tablurio code`,html:layout({lang:'en',title:'Confirm your email address',
    body:para('Here is your verification code:')+codeBox(code)+para('It is valid for 15 minutes. If you did not create an account, ignore this email.')}),
    text:`Your Tablurio code: ${code} (valid for 15 minutes).`}),
  reset:({code})=>({subject:`${code} — reset your password`,html:layout({lang:'en',title:'Forgot your password',
    body:para('Here is your code to choose a new password:')+codeBox(code)+para('It is valid for 15 minutes. If you did not ask for this, ignore this email: your password stays the same.')}),
    text:`Your code to reset your Tablurio password: ${code} (valid for 15 minutes).`}),
  ready:({title,url})=>({subject:`Your sheet music is ready: ${title}`,html:layout({lang:'en',title:'Your sheet music is ready 🎶',
    body:para(`“${title}” has just been transcribed. You can listen to it, read it and download it.`),button:{label:'Open my sheet music',url}}),
    text:`Your sheet music “${title}” is ready: ${url}`})
};

const TEMPLATES={
  ...NUDGES_FR,
  signin:({code})=>({subject:`${code} — ton code de connexion Tablurio`,html:layout({title:'Connecte-toi à Tablurio',
    body:para('Saisis ce code pour accéder à ton compte :')+codeBox(code)+para('Ce code est valable 15 minutes et ne peut servir qu’une fois. Si tu n’as rien demandé, ignore cet email. Ne partage jamais ce code.')}),
    text:`Ton code de connexion Tablurio : ${code} (valable 15 minutes). Ne partage jamais ce code.`}),
  verify:({code})=>({subject:`${code} — ton code Tablurio`,html:layout({title:'Confirme ton adresse email',
    body:para('Voici ton code de vérification :')+codeBox(code)+para('Il est valable 15 minutes. Si tu n’as pas créé de compte, ignore cet email.')}),
    text:`Ton code Tablurio : ${code} (valable 15 minutes).`}),
  reset:({code})=>({subject:`${code} — réinitialise ton mot de passe`,html:layout({title:'Mot de passe oublié',
    body:para('Voici ton code pour choisir un nouveau mot de passe :')+codeBox(code)+para('Il est valable 15 minutes. Si tu n’as rien demandé, ignore cet email : ton mot de passe ne change pas.')}),
    text:`Ton code pour réinitialiser ton mot de passe Tablurio : ${code} (valable 15 minutes).`}),
  ready:({title,url})=>({subject:`Ta partition est prête : ${title}`,html:layout({title:'Ta partition est prête 🎶',
    body:para(`« ${title} » vient d’être transcrit. Tu peux l’écouter, la lire et la télécharger.`),button:{label:'Ouvrir ma partition',url}}),
    text:`Ta partition « ${title} » est prête : ${url}`}),
  alert:({title,detail,url})=>({subject:`⚠️ Génération en échec : ${title}`,html:layout({title:'Une génération a échoué',
    body:para(`Morceau : ${title}`)+para(`Erreur : ${detail}`)+para('Une nouvelle tentative automatique a déjà été faite.'),button:url?{label:'Voir le tableau de bord',url}:null}),
    text:`Génération en échec : ${title} — ${detail}`})
};

/** Sends one email. Returns {sent:true} or {sent:false,reason}. Never throws. */
async function sendEmail(to,template,data){
  if(!emailEnabled())return {sent:false,reason:'disabled'};
  const message=(data?.lang==='en'&&TEMPLATES_EN[template]||TEMPLATES[template])(data);
  try{
    const response=await fetch('https://api.resend.com/emails',{method:'POST',
      headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({from:process.env.EMAIL_FROM,to:[to],subject:message.subject,html:message.html,text:message.text,
        // One-click unsubscribe shown by Gmail and others on follow-up emails.
        ...(data?.unsubscribe?{headers:{'List-Unsubscribe':`<${data.unsubscribe}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}}:{})}),
      signal:AbortSignal.timeout(8000)});
    if(!response.ok){
      const detail=(await response.text()).slice(0,200);
      console.error('email:',template,response.status,detail);
      // The provider's answer (e.g. domain not verified, quota) is kept so the follow-up report can show it.
      return {sent:false,reason:'provider',status:response.status,detail};
    }
    return {sent:true};
  }catch(error){
    console.error('email:',template,error.message);
    return {sent:false,reason:'network',detail:error.message};
  }
}

module.exports={emailEnabled,sendEmail,TEMPLATES,TEMPLATES_EN,SITE,langOf,countryOf,langChosen,emailLang,FRANCOPHONE};
