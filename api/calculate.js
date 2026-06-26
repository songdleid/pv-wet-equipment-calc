// Vercel Serverless Function — 光伏湿法设备选型计算
// 部署: vercel deploy (根目录需有 vercel.json)
// 本地测试: vercel dev

// ═══════════════════ DATA ═══════════════════
const TANK_MAT={PP:{acid:'良',alkali:'优',tMax:90,ion:'中',cost:'低',use:'酸碱槽(无强氧化剂)'},PVDF:{acid:'优',alkali:'❌热浓',tMax:150,ion:'低',cost:'中',use:'酸槽(HF/浓酸)'},PFA:{acid:'优',alkali:'优',tMax:260,ion:'极低',cost:'极高',use:'半导体级/极端工况'},PTFE:{acid:'优',alkali:'优',tMax:260,ion:'极低',cost:'极高',use:'衬里/密封(不可焊)'},石英:{acid:'优(❌HF)',alkali:'⚠热浓',tMax:1100,ion:'零',cost:'中高',use:'SPM/SC-1/SC-2/热磷酸'},'316L SS':{acid:'❌HF/HCl',alkali:'✅',tMax:400,ion:'高',cost:'中',use:'碱槽(非超纯)'},'PVC-U':{acid:'良(❌HF)',alkali:'良',tMax:60,ion:'一般',cost:'低',use:'低温低压'},CPVC:{acid:'良',alkali:'良',tMax:90,ion:'一般',cost:'低',use:'中温升级PVC'}};
const PIPE_MAT={PPH:{acid:'良',alkali:'优',tMax:90,weld:'✅',flame:'HB',ion:'中',price:'20-60',use:'酸碱主管路'},PVDF:{acid:'优',alkali:'❌',tMax:150,weld:'✅',flame:'V0',ion:'低',price:'80-200',use:'高温/浓酸/强氧化酸'},'Clean-PVC':{acid:'良²',alkali:'良',tMax:60,weld:'Δ',flame:'HB',ion:'低',price:'15-40',use:'纯水系统'},PPC:{acid:'良',alkali:'优',tMax:80,weld:'✅',flame:'HB',ion:'中',price:'25-65',use:'双氧水工段'},PPN:{acid:'良',alkali:'优',tMax:85,weld:'✅',flame:'V0',ion:'中',price:'30-80',use:'废气风管'},PFA:{acid:'优',alkali:'优',tMax:260,weld:'✅',flame:'V0',ion:'低',price:'200-500',use:'极端工况/软管衬里'},PTFE:{acid:'优',alkali:'优',tMax:260,weld:'❌',flame:'V0',ion:'低',price:'300-800',use:'极端密封/垫片'}};
const PN_LV=[{pn:6,name:'PN6',p:6},{pn:10,name:'PN10',p:10},{pn:16,name:'PN16',p:16},{pn:25,name:'PN25',p:25}];
const SDR_MAP={16:'SDR11',10:'SDR13.6',6:'SDR17',4:'SDR26'};
const SDR_INF={'SDR11':{w50:'5.0mm',use:'泵出口/高压段',d:'厚壁'},'SDR13.6':{w50:'4.0mm',use:'酸碱主管路',d:'标准'},'SDR17':{w50:'3.2mm',use:'低压支管',d:'薄壁'},'SDR26':{w50:'2.1mm',use:'排液/通风',d:'超薄'}};
const DN_TBL=[{max:2,dn:25,od:32,idLo:25,idHi:27},{max:5,dn:40,od:50,idLo:41,idHi:43},{max:10,dn:50,od:63,idLo:53,idHi:55},{max:15,dn:65,od:75,idLo:64,idHi:66},{max:20,dn:80,od:90,idLo:78,idHi:80},{max:30,dn:100,od:110,idLo:96,idHi:99},{max:50,dn:125,od:140,idLo:124,idHi:127},{max:80,dn:150,od:160,idLo:142,idHi:146},{max:100,dn:150,od:160,idLo:142,idHi:146}];
const DR_PTS=[{t:20,c:1},{t:40,c:0.80},{t:60,c:0.64},{t:70,c:0.50},{t:80,c:0.40},{t:85,c:0.35},{t:90,c:0.30},{t:100,c:0.01}];
const FLUID_RHO={KOH:1080,NaOH:1080,HF:1030,HCl:1030,HNO3:1050,H2SO4:1840,H3PO4:1570,MIXED:1080,H2O2:1110,DI:1000,EXHAUST:1.2};
const PLATE_BASE={400:{0:10,600:6,500:5,400:5,300:5},600:{0:12,600:8,500:8,400:6,300:5},800:{0:15,600:10,500:10,400:8,300:6},1000:{0:20,600:12,500:12,400:10,300:8},1200:{0:25,600:15,500:15,400:12,300:10},1500:{0:99,600:18,500:18,400:15,300:12},1800:{0:99,600:22,500:20,400:18,300:15},2000:{0:99,600:25,500:22,400:20,300:18}};
const STD_THK=[2,3,4,5,6,8,10,12,15,18,20,25,30,35,40,50];
const WELD_TABLE=[{max:5,method:'热风焊(单面)',bevel:'单V 90° 不钝边'},{max:12,method:'热风焊/挤出焊',bevel:'单V 70-80°'},{max:20,method:'挤出焊(主力)',bevel:'X型双面 60-70°'},{max:30,method:'挤出焊+热熔对接',bevel:'X型双面+钝边2-3mm'},{max:99,method:'热熔对接+挤出加固',bevel:'X型+钝边2-3mm'}];

// ═══════════════════ CORE FUNCTIONS ═══════════════════
function hasHF(m){return m==='HF'||m==='MIXED'}
function selTank(m,conc,t,concHN){
  if(!m)return{mat:'—',reason:'',available:[],excluded:[]};
  if(m==='KOH'||m==='NaOH'){
    if(t<=85&&conc<=50)return{mat:'PP',reason:'碱液≤85°C,PP完美兼容',available:['PP','PFA','PTFE','316L SS'],excluded:['PVDF(怕碱)','石英(热浓碱蚀)','PVC-U(超温)'],choice:'PP',alt:'PFA(半导体级)/316L(非超纯)'};
    if(t>85)return{mat:'PFA/PTFE',reason:'碱液>85°C,超PP温度上限',available:['PFA','PTFE'],excluded:['PP(超温)','PVDF(怕碱)','石英(碱蚀)','316L(离子析出)'],choice:'PFA',alt:'PTFE(不可焊)'};
  }
  const exc=[];
  if(hasHF(m)){exc.push('石英(HF腐蚀SiO₂!)','316L SS(F⁻破坏钝化)','玻璃','陶瓷');if(conc<=10&&t<=40&&m==='HF')return{mat:'PP/PVDF',reason:'稀HF+室温,PP可用(3-5年)/PVDF更长寿命',available:['PP','PVDF','PFA','PTFE'],excluded:exc,choice:'PP',alt:'PVDF(8-15年寿命)'};if(t<=150&&conc<=70)return{mat:'PVDF',reason:'HF浓度/温度升高→PVDF最优',available:['PVDF','PFA','PTFE'],excluded:[...exc,'PP(长期风险)'],choice:'PVDF',alt:'PFA(半导体级)'};return{mat:'PFA',reason:'高温/高浓度HF→PFA',available:['PFA','PTFE'],excluded:[...exc,'PVDF(超温)'],choice:'PFA'}}
  if(m==='H2SO4'&&conc>80&&t>100){exc.push('PP(超温+碳化)','PVDF(超温+氧化)','PVC-U','CPVC','316L SS(晶间腐蚀)');return{mat:'石英',reason:'SPM=浓H₂SO₄+强氧化剂+高温→石英唯一选择',available:['石英','PFA(备选)'],excluded:exc,choice:'石英',alt:'PFA(复杂管路)'}}
  if(m==='H3PO4'&&t>120){exc.push('PP(超温)','PVDF(超温)','PVC-U','CPVC');return{mat:'石英',reason:'热H₃PO₄→石英(对H₃PO₄惰性,温度无压力)',available:['石英','PFA'],excluded:exc,choice:'石英',alt:'PFA(复杂管路)'}}
  if(m==='HCl'){if(t<=60)return{mat:'PP',reason:'HCl稀溶液+中低温→PP足够',available:['PP','PVDF','PFA','PTFE','石英','PVC-U','CPVC'],excluded:['316L SS(Cl⁻点蚀)'],choice:'PP',alt:'PVDF(更长寿命)'};if(t<=150)return{mat:'PVDF',reason:'HCl高温→PVDF',available:['PVDF','PFA','PTFE','石英'],excluded:['PP(超温)','316L SS'],choice:'PVDF'};return{mat:'PFA/石英',reason:'高温HCl→PFA或石英',available:['PFA','石英'],excluded:['PP','PVDF','316L SS']}}
  if(m==='HNO3'){if(conc<=30&&t<=60)return{mat:'PP',reason:'稀HNO₃+中低温→PP可用',available:['PP','PVDF','PFA','石英'],excluded:['316L SS'],choice:'PP',alt:'PVDF(更长寿命)'};if(conc<=65&&t<=150)return{mat:'PVDF',reason:'HNO₃浓度/温度升高→PVDF',available:['PVDF','PFA','石英'],excluded:['PP(氧化)','316L SS'],choice:'PVDF'};return{mat:'PFA/石英',reason:'浓/高温HNO₃→PFA或石英',available:['PFA','石英'],excluded:['PP','PVDF','316L SS']}}
  if(m==='H2SO4'){if(conc<=60&&t<=60)return{mat:'PP',reason:'稀H₂SO₄+低温→PP可用',available:['PP','PVDF','PFA','石英'],excluded:['316L SS'],choice:'PP'};if(t<=150)return{mat:'PVDF',reason:'H₂SO₄浓度升高→PVDF',available:['PVDF','PFA','石英'],excluded:['PP','316L SS'],choice:'PVDF'}}
  if(m==='H3PO4'&&t<=60)return{mat:'PP',reason:'H₃PO₄+低温→PP可用',available:['PP','PVDF','PFA','石英'],excluded:['316L SS'],choice:'PP'}
  if(m==='H2O2')return{mat:'PP',reason:'H₂O₂≤30%+≤80°C→PP可用',available:['PP','PFA','PTFE'],excluded:['PVDF(氧化风险)','316L SS'],choice:'PP',alt:'PFA(超纯)'}
  if(m==='DI')return{mat:'Clean-PVC/PP',reason:'纯水无腐蚀→Clean-PVC(离子低)/PP(性价比)',available:['PP','Clean-PVC','PVDF','PFA','石英'],excluded:['316L SS(离子污染!)'],choice:'PP',alt:'石英(半导体级零析出)'}
  if(m==='EXHAUST')return{mat:'PPN/PP',reason:'废气→PPN(阻燃V-0)或PP',available:['PPN','PP','PVC-U'],excluded:['316L SS'],choice:'PPN'}
  if(m==='MIXED'){if(t<=40&&conc<=20&&concHN<=30)return{mat:'PP/PVDF',reason:'常温混酸→PP可用(短期)/PVDF推荐',available:['PP','PVDF','PFA','PTFE'],excluded:['石英(HF!)','316L SS'],choice:'PVDF',alt:'PFA(半导体)'};if(t<=150&&concHN<=50)return{mat:'PVDF',reason:'混酸升温→PVDF',available:['PVDF','PFA','PTFE'],excluded:['石英','PP','316L SS'],choice:'PVDF',alt:'PFA'};return{mat:'PFA',reason:'混酸极端工况→PFA',available:['PFA','PTFE'],excluded:['石英','PP','PVDF','316L SS'],choice:'PFA'}}
  return{mat:'PP',reason:'默认推荐(请验证化学兼容性)',available:['PP','PVDF','PFA','石英'],excluded:['316L SS(谨慎)'],choice:'PP'};
}
function derate(t){if(t<=20)return 1;if(t>100)return 0;for(let i=0;i<DR_PTS.length-1;i++)if(t>=DR_PTS[i].t&&t<=DR_PTS[i+1].t){const r=(t-DR_PTS[i].t)/(DR_PTS[i+1].t-DR_PTS[i].t);return DR_PTS[i].c+r*(DR_PTS[i+1].c-DR_PTS[i].c)}return 0}
function selPipe(m,conc,t,concHN){if(m==='KOH'||m==='NaOH'){if(t<=85)return{mat:'PPH',reason:'碱液≤85°C→PPH完美兼容'};return{mat:'PFA/PTFE',reason:'碱液>85°C→超PP温度上限'}}if(m==='H2O2')return{mat:'PPC',reason:'H₂O₂→PPC耐双氧水最优'};if(m==='DI')return{mat:'Clean-PVC/PPH',reason:'纯水→Clean-PVC(离子低)/PPH(性价比)'};if(m==='EXHAUST')return{mat:'PPN',reason:'废气需阻燃V-0→PPN'};if(m==='HNO3'&&conc>30)return{mat:'PVDF',reason:'HNO₃>30%强氧化性→必须PVDF'};if(m==='H2SO4'&&conc>60)return{mat:'PVDF',reason:'H₂SO₄>60%浓硫酸→必须PVDF'};if((m==='HF'||m==='MIXED')&&t>80)return{mat:'PVDF',reason:'含HF+>80°C→高温酸必须PVDF'};if(m==='HCl'&&t>80)return{mat:'PVDF',reason:'HCl+>80°C→高温酸用PVDF'};if(m==='MIXED'&&t>40)return{mat:'PVDF',reason:'混酸HF+HNO₃+>40°C→必须PVDF'};if(m==='MIXED'&&concHN>30)return{mat:'PVDF',reason:'混酸中HNO₃>30%→PVDF'};return{mat:'PPH',reason:'常温/低浓度酸→PPH足够'}}
function selPN(pres,t){const dp=pres*1.5;const c=derate(t);const rs=[];let sl=null;for(const x of PN_LV){const a=x.p*c;const ok=a>=dp;rs.push({...x,actual:a,ok});if(ok&&!sl)sl={...x,actual:a,ok}}if(!sl&&c===0)return{results:rs,selected:null,dp,c,error:'温度>100°C,PP材料失效'};if(!sl)return{results:rs,selected:null,dp,c,error:'无合适PN等级'};return{results:rs,selected:sl,dp,c}}
function selDN(flow){for(const d of DN_TBL)if(flow<=d.max)return d;return{max:1/0,dn:200,od:225,idLo:203,idHi:208}}
function selSDR(pn){const lv=[16,10,6,4];for(const p of lv)if(pn>=p)return SDR_MAP[p];return'SDR26'}
function calcPlate(liquidDepth,stiffSpace,temp,sg){const depths=Object.keys(PLATE_BASE).map(Number).sort((a,b)=>a-b);let hKey=depths[0];for(const d of depths)if(liquidDepth<=d){hKey=d;break}if(liquidDepth>depths[depths.length-1])hKey=depths[depths.length-1];const row=PLATE_BASE[hKey];if(!row)return{error:'液深数据缺失'};let sKey=0;if(stiffSpace>0){const spKeys=[300,400,500,600];for(const s of spKeys){if(stiffSpace<=s){sKey=s;break}}if(sKey===0)sKey=600}let base=row[sKey];if(base===undefined)base=row[600];if(base===99)return{error:'液深'+liquidDepth+'mm无加强筋不推荐'};let Kt=1.0;if(temp>40&&temp<=60)Kt=1.2;else if(temp>60&&temp<=80)Kt=1.4;else if(temp>80&&temp<=90)Kt=1.7;else if(temp>90)Kt=99;if(Kt===99)return{error:'温度>90°C不推荐PP板材'};const Kd=1.0+(sg-1.0)*0.5;const calc=base*Kt*Kd;let final=STD_THK[0];for(const t of STD_THK)if(t>=calc){final=t;break}let weld=WELD_TABLE[0];for(const w of WELD_TABLE)if(final<=w.max){weld=w;break}return{base,hKey,sKey,Kt,Kd,calc,final,weld}}
function calcFrictionLoss(flow,dn,length,rho){const D=dn.idLo/1000;if(D<=0)return{velocity:0,Re:0,f:0.02,hf:0,hf_bar:0,hm:0,totalLoss:0};const A=Math.PI*D*D/4;const v=flow/3600/A;const Re=rho*v*D/0.001;let f=0.02;if(Re<2000)f=64/Re;else if(Re<1e5)f=0.316/Math.pow(Re,0.25);const hf=f*(length/D)*(v*v/2/9.81);const hm=3.5*(v*v/2/9.81);return{velocity:v,Re,f,hf,hf_bar:hf*rho*9.81/1e5,hm,totalLoss:hf+hm}}
function calcPump(flow,staticHead,pipeLength,dnResult,rho){const ff=calcFrictionLoss(flow,dnResult,pipeLength,rho);const Htotal=staticHead+ff.totalLoss;const Q=flow/3600;const Pshaft=rho*9.81*Q*Htotal/(0.65*1000);return{...ff,Htotal,eta:0.65,Pshaft,Pmotor:Pshaft/0.9,Psafety:Pshaft/0.9*1.15,Q}}

// ═══════════════════ VERCEL HANDLER ═══════════════════
export default async function handler(req, res){
  // CORS
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Methods','POST,GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS'){res.statusCode=204;res.end();return}

  // Health check
  if(req.method==='GET'){
    res.statusCode=200;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({ok:true,status:'healthy',time:new Date().toISOString()}));
    return;
  }

  // Calculate
  if(req.method==='POST'){
    try{
      // Parse body - handle both pre-parsed and raw cases
      let p=req.body;
      if(!p||typeof p==='string'){
        p=JSON.parse(typeof req.body==='string'?req.body:await readBody(req));
      }
      const m=p.media||p.m;
      const tank=selTank(m,p.conc||0,p.temp||25,p.concHN||0);
      const pipe=selPipe(m,p.conc||0,p.temp||25,p.concHN||0);
      const pnR=selPN(p.pres||4,p.temp||25);
      const dnR=selDN(p.flow||10);
      const sdr=pnR.selected?selSDR(pnR.selected.pn):'—';
      const sg=(FLUID_RHO[m]||1000)/1000;
      const tankVol=((p.tankLen||1500)/1000)*((p.tankWid||1000)/1000)*((p.liquidDepth||1000)/1000);
      const cyclesPerHr=(p.flow||10)/tankVol;
      const plate=calcPlate(p.liquidDepth||1000,p.stiffSpace||500,p.temp||25,sg);
      const rho=FLUID_RHO[m]||1000;
      const pump=calcPump(p.flow||10,p.staticHead||8,p.pipeLen||20,dnR,rho);
      res.statusCode=200;res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({ok:true,data:{tank,pipe,pnR,dnR,sdr,plate,pump,tankVol,cyclesPerHr,rho}}));
    }catch(e){
      res.statusCode=400;res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({ok:false,error:e.message}));
    }
    return;
  }

  res.statusCode=404;res.end('Not Found');
}

function readBody(req){return new Promise((resolve,reject)=>{
  let data='';req.on('data',c=>data+=c);req.on('end',()=>resolve(data));req.on('error',reject);
})}
