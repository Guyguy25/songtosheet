#!/usr/bin/env node
'use strict';
/**
 * Offre un mois de Starter ou de Pro (ou une autre durée) à un compte, sans Whop ni carte bancaire.
 * Sert pour un geste commercial (ex. : excuses après un bug). Un compte qui paie déjà garde son offre.
 *
 *   MONGODB_URI="…" node dev/offrir-mois.js client@exemple.fr [pro|starter] [jours=30]
 *
 * Le cadeau est marqué billing.gift = 'geste' : il ne compte pas comme un paiement dans les KPI.
 */
const {MongoClient}=require('mongodb');
const {effectiveTier}=require('../lib/billing');

async function main(){
  const [email,tier='pro',daysArg='30']=process.argv.slice(2);
  const days=Number(daysArg);
  if(!email||!['pro','starter'].includes(tier)||!Number.isInteger(days)||days<1||days>366){
    console.error('Usage : MONGODB_URI="…" node dev/offrir-mois.js email [pro|starter] [jours=30]');process.exit(1);
  }
  if(!process.env.MONGODB_URI){console.error('MONGODB_URI manquant.');process.exit(1);}
  const client=await new MongoClient(process.env.MONGODB_URI).connect();
  try{
    const users=client.db(process.env.MONGODB_DB_NAME||'songtosheet').collection('users');
    const user=await users.findOne({email:email.trim().toLowerCase()});
    if(!user){console.error('Aucun compte avec cet email.');process.exit(1);}
    const now=new Date();
    const current=effectiveTier(user,now);
    if(current==='lifetime'||(current!=='free'&&!user.billing?.gift)){
      console.log(`Ce compte a déjà une offre payante (${current}) : rien n’est changé.`);return;
    }
    const period_end=new Date(now.getTime()+days*86400000);
    await users.updateOne({_id:user._id},{$set:{billing:{membership_id:`gift-geste-${user._id}`,tier,status:'gift',active:true,
      gift:'geste',period_end,cancel_at_period_end:true,manage_url:null,updated_at:now}}});
    console.log(`${tier==='pro'?'Pro':'Starter'} offert à ${email} jusqu’au ${period_end.toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'})}.`);
  }finally{await client.close();}
}
main().catch(error=>{console.error(error.message);process.exit(1);});
