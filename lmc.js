// lmc.js — sesión, perfil, ranking e historial compartidos por todos los juegos de La Mesa Chica F.C.
// Cada juego hace:  const {LMC} = await import('./lmc.js');
const FIREBASE_CONFIG={apiKey:"AIzaSyBfb8nQbo-Ps3uCx_iwTusIk0hA937B7C0",authDomain:"lamesachica-b1afd.firebaseapp.com",projectId:"lamesachica-b1afd",storageBucket:"lamesachica-b1afd.firebasestorage.app",messagingSenderId:"919253970047",appId:"1:919253970047:web:e97f3fcde6dc80b953a34a",measurementId:"G-ZKT3K99XBJ"};

const B='https://www.gstatic.com/firebasejs/10.12.2/';
const [{initializeApp},A,F]=await Promise.all([import(B+'firebase-app.js'),import(B+'firebase-auth.js'),import(B+'firebase-firestore.js')]);
const app=initializeApp(FIREBASE_CONFIG),auth=A.getAuth(app),db=F.getFirestore(app);

const DEF={played:0,won:0,points:0,pts_penales:0,goals_daro:0,daro_played:0,daro_best:0,truco_played:0,truco_won:0};
const okImg=u=>typeof u==='string'&&(u.startsWith('data:image/')||u.startsWith('https://'));
const inApp=/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|MicroMessenger|Messenger|; wv\)/i.test(navigator.userAgent);
const firstName=u=>(u.displayName||'Jugador').split(' ')[0].slice(0,16);

let me=null;const subs=new Set();let _ready;const ready=new Promise(r=>{_ready=r});
const emit=()=>subs.forEach(f=>{try{f(me)}catch(e){console.warn(e)}});

A.onAuthStateChanged(auth,async u=>{
  me=null;
  if(u){
    const ref=F.doc(db,'users',u.uid);
    try{
      const s=await F.getDoc(ref);
      if(s.exists()){
        const d=s.data();me={uid:u.uid,...DEF,...d};
        const miss={};for(const k in DEF)if(d[k]===undefined)miss[k]=DEF[k];
        if(Object.keys(miss).length)await F.updateDoc(ref,miss);
      }else{
        const d={name:firstName(u),avatar:u.photoURL||'',...DEF};
        await F.setDoc(ref,d);me={uid:u.uid,...d};
      }
    }catch(e){
      console.warn('perfil',e);
      me={uid:u.uid,name:firstName(u),avatar:u.photoURL||'',...DEF,offline:true};
    }
  }
  _ready();emit();
});

const MSG={
  'auth/unauthorized-domain':()=>'Este sitio no está autorizado en Firebase: agregá "'+location.hostname+'" en Authentication > Settings > Authorized domains.',
  'auth/operation-not-allowed':()=>'El acceso con Google no está habilitado en Firebase (Authentication > Sign-in method > Google).',
  'auth/popup-closed-by-user':()=>'Se cerró la ventana antes de terminar. Probá de nuevo o usá "Entrar sin ventana".',
  'auth/cancelled-popup-request':()=>'Se canceló la ventana. Probá de nuevo.',
  'auth/popup-blocked':()=>'El navegador bloqueó la ventana. Usá "Entrar sin ventana".',
  'auth/network-request-failed':()=>'Sin conexión con Google. Revisá tu internet.'
};

export const LMC={
  ready,
  get user(){return me},
  inApp,okImg,
  onChange(f){subs.add(f);ready.then(()=>{if(subs.has(f))f(me)});return()=>subs.delete(f)},
  explain(e){const c=(e&&e.code)||'error';return((MSG[c]?MSG[c]():'No se pudo iniciar sesión.')+' ['+c+']')},

  async login(){
    if(inApp){const e=new Error('inapp');e.code='inapp';throw e}
    const p=new A.GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
    await A.signInWithPopup(auth,p);
  },
  async loginRedirect(){await A.signInWithRedirect(auth,new A.GoogleAuthProvider())},
  logout(){return A.signOut(auth)},
  redirectResult(){return A.getRedirectResult(auth)},

  async saveProfile({name,avatar}){
    if(!me)throw new Error('sin sesión');
    const d={name:String(name||me.name).trim().slice(0,16)||me.name,avatar:okImg(avatar)?avatar:''};
    await F.updateDoc(F.doc(db,'users',me.uid),d);Object.assign(me,d);emit();
  },
  async getProfile(uid){
    const s=await F.getDoc(F.doc(db,'users',String(uid)));
    return s.exists()?{uid:s.id,...s.data()}:null;
  },

  // Guarda el resultado de un juego: suma puntos al ranking y deja una línea en el historial.
  // Penales: solo cuenta contra otra persona (online). Desafío del Daro: cuenta cada intento.
  async record(r){
    if(!me||me.offline)return false;
    const inc={};let pts=0;
    if(r.game==='penales'){
      if(r.mode!=='online')return false;
      pts=r.won?3:1;inc.played=1;inc.won=r.won?1:0;inc.pts_penales=pts;
    }else if(r.game==='daro'){
      pts=r.my+(r.won?3:0);inc.goals_daro=r.my;if(!r.bonus)inc.daro_played=1;
    }else if(r.game==='truco'){
      pts=r.won?3:0;inc.truco_played=1;inc.truco_won=r.won?1:0;
    }else return false;
    inc.points=pts;
    const upd={};for(const k in inc)upd[k]=F.increment(inc[k]);
    const best=r.best!==undefined?r.best:r.my;
    if(r.game==='daro'&&best>(me.daro_best||0))upd.daro_best=best;
    try{
      await F.updateDoc(F.doc(db,'users',me.uid),upd);
      if(!r.bonus)await F.addDoc(F.collection(db,'users',me.uid,'history'),{
        game:r.game,mode:r.mode||'online',oppUid:r.oppUid||null,oppName:String(r.oppName||'Rival').slice(0,16),
        my:r.my,opp:r.opp,won:!!r.won,ts:F.serverTimestamp()});
      for(const k in inc)me[k]=(me[k]||0)+inc[k];
      if(upd.daro_best!==undefined)me.daro_best=best;
      emit();return pts;
    }catch(e){console.warn('record',e);return false}
  },

  async ranking(field,n=20){
    const s=await F.getDocs(F.query(F.collection(db,'users'),F.orderBy(field,'desc'),F.limit(n)));
    return s.docs.map(d=>({uid:d.id,...d.data()})).filter(p=>p[field]>0);
  },
  async history(n=80){
    if(!me)return[];
    const s=await F.getDocs(F.query(F.collection(db,'users',me.uid,'history'),F.orderBy('ts','desc'),F.limit(n)));
    return s.docs.map(d=>{const x=d.data();return{...x,ts:x.ts&&x.ts.toDate?x.ts.toDate():null}});
  },

  // Dibuja en `el` la barra de sesión (para usar dentro de cada juego)
  mountBar(el,hub='index.html'){
    const draw=u=>{
      el.textContent='';
      if(u){
        const a=document.createElement('span');a.className='av';
        if(okImg(u.avatar)){const i=new Image();i.src=u.avatar;i.referrerPolicy='no-referrer';i.alt='';a.appendChild(i)}else a.textContent=(u.name||'J')[0].toUpperCase();
        const n=document.createElement('b');n.textContent=u.name;
        const l=document.createElement('a');l.href=hub+'#ranking';l.textContent='🏆 Ranking';l.className='lnk';
        el.append(a,n,l);
      }else{
        const t=document.createElement('span');t.className='note';t.textContent='Jugás como invitado.';
        const l=document.createElement('a');l.href=hub+'#login';l.textContent='Entrar con Google para sumar al ranking';l.className='lnk';
        el.append(t,l);
      }
    };
    draw(null);return this.onChange(draw);
  }
};
