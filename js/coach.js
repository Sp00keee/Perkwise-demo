/* =====================================================================
   js/coach.js  ·  The Perkwise coach engine (scripted)
   ---------------------------------------------------------------------
   What it does
     PW.coach.route(question, {fixed})  picks a scripted answer.
       Keyword routing in route() (bottom of this file) decides which
       answer function runs. Each answer is built from the sample data
       in data.js, so it always matches the rest of the app.
     PW.coach.tokenize(paragraphs)  splits an answer into words for the
       word-by-word "streaming" effect in app.js.
     PW.coach.clean(text)  strips dashes and markdown from live answers.
     PW.coach.live  the optional live AI path (see the end of the file).

   The stance (do not change without changing the pitch):
     Perkwise shows numbers and tradeoffs and leaves the choice to the
     person. It never says buy or don't buy, never picks a fund, stock,
     lender, card or product, earns no commissions, and every answer
     ends by handing the choice back ("Your call.").

   Ported from v1 (prototype/index.html) with the same wording and
   math. The only change: answers read state through F (true once the
   401(k) fix is done) instead of v1's S.fixed.
   ===================================================================== */
(function (PW) {
  'use strict';

  var D = PW.DATA, calc = PW.calc;

  /* F = has Jordan already raised to 5%? PCT = their 401(k) percent now (v3: the
     "Change my contribution" sheet can set any 0 to 15). Both set by route(). */
  var F = false, PCT = 3;

  /* Short aliases so the v1 answer code reads the same. */
  var J = {
    first: D.person.first, company: D.person.company, salary: D.pay.salary, gross: D.pay.gross,
    th: D.pay.takeHome, thFixed: D.pay.takeHomeFixed, hsa: D.hsa.balance,
    checking: D.accounts.checking, savings: D.accounts.savings, brokerage: D.accounts.brokerage,
    card: D.accounts.card, rent: D.rent, deductible: D.hsa.deductible
  };
  var SPENT = calc.spent;
  var money = PW.fmt.money;
  function thNow() { return calc.takeHome(PCT); }       // take-home a paycheck
  function monthTH() { return calc.monthTakeHome(PCT); } // take-home a month
  function leftM() { return calc.leftMonth(PCT); }       // left a month after spending
  function leftP() { return calc.leftPaycheck(PCT); }    // left a paycheck after spending

  /* ---- Small helpers ---- */
  /** Turn a ratio into plain words ("about a third"). */
  function frac(r){
    if(r<0.2) return 'a small slice';
    if(r<0.3) return 'about a quarter';
    if(r<0.42) return 'about a third';
    if(r<0.6) return 'about half';
    if(r<0.72) return 'about two thirds';
    if(r<0.8) return 'about three quarters';
    if(r<0.92) return 'more than four-fifths';
    if(r<=1) return 'nearly all';
    return 'more than all';
  }
  /** "a" or "an" before a dollar amount ("an $800 couch", "an $18,000 truck"). */
  function art(n){var s=String(Math.round(n));return (/^8/.test(s)||(/^1[18]/.test(s)&&s.length%3===2))?'an':'a';}
  /** Monthly loan payment (standard amortization). apr is a decimal, e.g. 0.07. */
  function payment(principal,apr,months){var r=apr/12;return principal*r/(1-Math.pow(1+r,-months));}
  /** Round up to the next $5. (Kept from v1; not used by current answers.) */
  function round5(n){return Math.ceil(n/5)*5;}
  /** Round to the nearest $50. (Kept from v1; not used by current answers.) */
  function round50(n){return Math.round(n/50)*50;}

  /* ---- Answers. Each returns {p:[paragraphs], src:"Based on ...", assume:[...]}.
     **double asterisks** mark the numbers that render bold. ---- */

  /** "Why should I put in 5%?": how the match works, the $34 tradeoff, vesting. Adapts after the fix. */
  function aWhy5(q){
    var why=/^\s*why\b/i.test(q||'');
    if(F) return {p:['You\'re already set. Your 401(k) moves to 5% with the Jan 8 paycheck, so you get Catawba Freight\'s **full match**.',
      'Here\'s why it mattered: Catawba Freight adds a dollar for every dollar you put in, up to 5% of your pay. At 3% that was **$60 a paycheck** from them. At 5% it\'s **$100**, which is **$1,040 more a year**.',
      'You can change it back anytime. It\'s your money and your call.'],src:'Catawba Freight 401(k) plan summary, your pay stub',
      fig:{v:'+$1,040',unit:'a year',sub:'Full match from the Jan 8 paycheck',tone:'accent'}};
    return {p:[(why?'Because ':'')+'Catawba Freight adds a dollar for every dollar you put in, up to 5% of your pay. You put in 3% now, so they add **$60 a paycheck**. At 5% they\'d add **$100**.',
      'That\'s **$40 more a paycheck, or $1,040 a year**, and it only shows up if you put in your part.',
      'The tradeoff: your take-home drops about **$34 a paycheck**, not the full $40, because the money goes in before taxes. The match also vests over 3 years, so if you left today you\'d keep a third of it.',
      'It\'s your call. If you want it, it\'s one tap on Home.'],src:'Catawba Freight 401(k) plan summary, your pay stub',
      fig:{v:'+$1,040',unit:'a year',sub:'About $34 less a paycheck',tone:'accent'}};
  }
  /** "Can I afford 5%?": take-home drop vs money left a month ($782 to $709), subscriptions offset. */
  function aAfford5(){
    if(F) return {p:['You already made the change, so here\'s how it lands. Your take-home goes down about **$34 a paycheck**, about $74 a month.',
      'After spending, you\'d still have about **'+money(leftM())+' a month** left over.',
      'If you\'d like to make up the difference, the two subscriptions you don\'t use cost **$80 a month**. Cancelling them more than covers it.',
      'And Catawba Freight now adds **$1,040 a year**. You can change your 5% back anytime. Your call.'],src:'Your pay stub and linked accounts',
      fig:{v:money(leftM()),unit:'a month left',sub:'About $34 less a paycheck at 5%',bar:[leftM(),782]}};
    return {p:['Going from 3% to 5% lowers your take-home by about **$34 a paycheck**, about $74 a month.',
      'You usually have about **$782 a month** left after spending. After the change you\'d have about **$709**, so there\'s still room for the usual stuff.',
      'If you\'d rather not feel it at all, the two subscriptions you haven\'t used since the fall cost **$80 a month**. Cancelling them more than covers the $34.',
      'In return, Catawba Freight adds **$40 more a paycheck, $1,040 a year**. Your call. If you want it, it\'s one tap on Home.'],src:'Your pay stub and linked accounts',
      fig:{v:'$709',unit:'a month left at 5%',sub:'Down from $782 · about $34 less a paycheck',bar:[709,782]}};
  }
  /** "Can I afford a $X car?": loan + insurance a month vs money left, down payment vs savings, a cheaper comparison. */
  function aCar(price,kind){
    kind=kind||'car';
    var moto=kind==='motorcycle';
    var down=Math.round(price*0.1/100)*100, loan=price-down;
    var pay=Math.round(payment(loan,0.07,60)), ins=moto?60:150, mo=pay+ins, L=leftM();
    // v3 pass 2 (P11): no filler opener (the question sits right above), no repeat of the Assumes row.
    var p=['**About '+money(mo)+' a month** for '+art(price)+' **'+money(price)+' '+kind+'**: '+money(pay)+' for the loan with '+money(down)+' down over 5 years, plus about '+money(ins)+' for insurance.'];
    if(mo>L) p.push('That\'s more than the **'+money(L)+' a month** you usually have left after spending, so you\'d be cutting somewhere else or dipping into savings each month.');
    else if(F) p.push('With your new 5%, you have about **'+money(L)+' a month** left after spending. This would take '+frac(mo/L)+' of it, leaving about **'+money(L-mo)+'**.');
    else { var after=L-74; p.push('You usually have about **'+money(L)+' a month** left after spending, so this would take '+frac(mo/L)+' of it.'+(after>mo?' If you also move to 5% for the full match, you\'d have about **'+money(after-mo)+' a month** of breathing room.':' If you also move to 5% for the full match, the two wouldn\'t both fit without other cuts.')); }
    if(down>J.savings+J.checking) p.push('The '+money(down)+' down payment is more than your savings and checking together.');
    else if(down>J.savings) p.push('The '+money(down)+' down payment is more than your '+money(J.savings)+' in savings, so part of it would come from checking.');
    else p.push('The '+money(down)+' down payment would come from savings, leaving '+money(J.savings-down)+' there as a cushion.');
    var cmp=price>12000?Math.round(price*0.6/1000)*1000:0, last='';
    if(cmp){var cd=Math.round(cmp*0.1/100)*100,cp=Math.round(payment(cmp-cd,0.07,60));last='For comparison, '+art(cmp)+' **'+money(cmp)+' '+kind+'** on the same terms is about '+money(cp+ins)+' a month with insurance. ';}
    p.push(last+'It\'s your call. I can run any price you\'re thinking about.');
    return {p:p,src:'Your pay, spending and linked accounts',assume:['7% loan rate for 5 years','10% down','about '+money(ins)+' a month for insurance'],
      fig:{v:money(mo),unit:'a month',sub:(mo>L?'More than the ':cap(frac(mo/L))+' of the ')+money(L)+' left each month',bar:[Math.min(mo,L),L],tone:mo>L?'loss':''}};
  }
  /* ---- Trip parsing: month, destination, nights ---- */
  var MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
  var MSHORT={jan:0,feb:1,apr:3,jun:5,jul:6,aug:7,sep:8,sept:8,oct:9,nov:10,dec:11};
  /** Capitalize the first letter. */
  function cap(s){return s.charAt(0).toUpperCase()+s.slice(1);}
  /** Find a month in the question (0-11), or -1. "May" only counts in month-like phrases. */
  function findMonth(lq){
    for(var i=0;i<12;i++){ if(i===4) continue; if(new RegExp('\\b'+MONTHS[i]+'\\b').test(lq)) return i; }
    if(/\b(in|during|this|next|for|by|around|early|late|mid)\s+may\b/.test(lq)||/\bmay\s*\?*$/.test(lq)) return 4;
    for(var k in MSHORT){ if(new RegExp('\\b'+k+'\\b\\.?').test(lq)) return MSHORT[k]; }
    if(/spring break/.test(lq)) return 2;
    if(/\bsummer\b/.test(lq)) return 6;
    if(/\b(christmas|thanksgiving)\b/.test(lq)) return /christmas/.test(lq)?11:10;
    return -1;
  }
  /** How many paychecks (every 2 weeks from Jan 8, 2027) land before the 1st of month mi. */
  function paychecksBefore(mi){
    var target=new Date(mi===11?2027:2027,mi,1), d=new Date(2027,0,8), n=0;
    while(d<target){n++;d=new Date(d.getTime()+14*864e5);}
    return n;
  }
  /* Words that can't start a destination, and words that end one. */
  var STOP_FIRST=['go','going','take','taking','travel','traveling','travelling','fly','flying','visit','visiting','afford','put','have','do','be','get','spend','save','buy','pay','see','me','my','your','a','an','it','this','that','there','here','work','us','them','him','her','something','somewhere','anywhere','afford','stay','book','plan','make','start','one','two','three','four','five','some','more','five','a','next','last','home','what','how','when','where'];
  var CUT=['in','for','on','next','this','during','with','over','around','by','and','or','before','after','when','if','from','nights','night','days','day','week','weeks','weekend','trip','vacation','month','months','year','soon','sometime','please','cost','budget','i','we','me','my','our','it','is','would','will','can','could','should','alone','together','to','at','for','spring','summer','fall','winter','break','getaway'];
  /** Pull a destination out of "trip to X", "visit X", "in X" (up to 3 words), or "". */
  function findDest(q){
    var words=q.replace(/[?!,;:()"]/g,' ').replace(/\.(\s|$)/g,' ').split(/\s+/).filter(Boolean);
    var lw=words.map(function(w){return w.toLowerCase();});
    var preps=['to','in','visit','visiting','see','at','around'];
    for(var i=0;i<lw.length;i++){
      if(preps.indexOf(lw[i])<0) continue;
      var got=[];
      for(var j=i+1;j<lw.length&&got.length<3;j++){
        var w=lw[j];
        if(CUT.indexOf(w)>=0||MONTHS.indexOf(w)>=0||MSHORT[w]!==undefined||!/^[a-z][a-z.'&-]*$/.test(w)) break;
        got.push(words[j]);
      }
      if(!got.length) continue;
      var first=got[0].toLowerCase();
      if(STOP_FIRST.indexOf(first)>=0&&first!=='the') continue;
      if(first==='the'&&got.length===1) continue;
      if(first==='may'&&got.length===1) continue;
      return got.map(function(w,ix){var l=w.toLowerCase();return (ix===0&&l==='the')?'the':(l.length<=3&&/^(nyc|dc|la|uk|usa)$/.test(l)?l.toUpperCase():cap(l));}).join(' ');
    }
    return '';
  }
  /** Bucket a destination for price estimates: home, drive, pricey U.S. city, near abroad, far, intl, dom. */
  function classify(dest){
    var d=' '+dest.toLowerCase()+' ';
    function has(list){return list.some(function(k){return d.indexOf(' '+k+' ')>=0;});}
    if(has(['charlotte'])) return 'home';
    if(has(['asheville','charleston','myrtle','atlanta','raleigh','durham','wilmington','outer banks','savannah','greenville','columbia','boone','gatlinburg','hilton head','beach','mountains','blue ridge','greensboro','chapel hill','knoxville','richmond','lake norman','smokies','folly'])) return 'drive';
    if(has(['hawaii','honolulu','maui','oahu','kauai','alaska','anchorage'])) return 'far';
    if(has(['mexico','cancun','tulum','bahamas','jamaica','canada','toronto','montreal','vancouver','costa rica','aruba','dominican','punta cana','caribbean','puerto rico','cabo','belize','bermuda','cozumel'])) return 'near';
    if(has(['europe','london','paris','rome','italy','spain','barcelona','madrid','france','germany','berlin','amsterdam','dublin','ireland','lisbon','portugal','greece','athens','tokyo','japan','seoul','korea','iceland','scotland','edinburgh','england','uk','prague','vienna','thailand','bangkok','bali','australia','sydney','india','china','vietnam','peru','brazil','colombia','argentina','morocco','egypt','africa','switzerland','croatia','turkey','istanbul','philippines','dubai'])) return 'intl';
    if(has(['new york','nyc','san francisco','boston','los angeles','la','miami','seattle','washington','dc','chicago','san diego','las vegas','vegas','nashville','austin','new orleans'])) return 'pricey';
    return 'dom';
  }
  /** "Can I afford a trip to X?": cost estimate, PTO days needed, saving per paycheck until the month. */
  function aTrip(q){
    var lq=q.toLowerCase();
    var dest=findDest(q);
    var nights=4, m;
    if((m=lq.match(/(\d{1,2})\s*-?\s*nights?\b/))) nights=+m[1];
    else if((m=lq.match(/(\d{1,2})\s*-?\s*days?\b/))) nights=Math.max(1,+m[1]-1);
    else if(/\b(a|one|1)\s*-?\s*week\b|\bweek-long\b|\bweeklong\b/.test(lq)) nights=7;
    else if(/\b(two|2)\s*-?\s*weeks\b/.test(lq)) nights=14;
    else if(/\bweekend\b/.test(lq)) nights=2;
    nights=Math.min(Math.max(nights,1),21);
    var mi=findMonth(lq), assumedMonth=mi<0; if(mi<0) mi=2;
    var named=!!dest; if(!dest) dest='Denver';
    var cls=classify(dest);
    var travel=320,hotel=140,food=50,travelTxt;
    if(cls==='drive'){travel=90;hotel=130;}
    if(cls==='home'){travel=0;hotel=0;}
    if(cls==='pricey'){travel=300;hotel=220;}
    if(cls==='far'){travel=750;hotel=220;food=60;}
    if(cls==='near'){travel=550;hotel=160;}
    if(cls==='intl'){travel=950;hotel=170;food=60;}
    var lodging=hotel*nights, eat=food*(nights+1), fun=Math.max(150,35*nights);
    var total=travel+lodging+eat+fun;
    if(cls==='home') travelTxt='no travel or hotel since it\'s right here in Charlotte';
    else if(cls==='drive') travelTxt='gas for the drive about '+money(travel)+', hotel about '+money(lodging)+' ('+money(hotel)+' a night)';
    else travelTxt='flight from Charlotte about '+money(travel)+', hotel about '+money(lodging)+' ('+money(hotel)+' a night)';
    var mName=cap(MONTHS[mi]);
    var p=[];
    if(named) p.push('Here\'s a rough plan for **'+nights+' night'+(nights>1?'s':'')+' in '+dest+'**'+(assumedMonth?', say in March.':' in '+mName+'.'));
    else p.push('Here\'s a rough plan. Say it\'s **'+nights+' nights in Denver in '+mName+'**. Swap in any place or month and I\'ll redo it.');
    p.push('**About '+money(total)+' all in**, all estimates: '+travelTxt+', food about '+money(eat)+', getting around and fun about '+money(fun)+'.'+(cls==='intl'||cls==='near'?' Add a passport if you don\'t have one.':''));
    var pto=Math.max(0,nights-2*Math.ceil(nights/7));
    var tl;
    if(nights===4) tl='**Time off:** leave Thursday night and come back Monday, and it takes **2 PTO days**.';
    else if(pto===0) tl='**Time off:** fit it into a weekend and it takes **no PTO**.';
    else tl='**Time off:** with a weekend in the middle, it takes about **'+pto+' PTO day'+(pto>1?'s':'')+'**.';
    if(pto>5) tl+=' That\'s more than the 5 days you carry into the new year, so you\'d also use days you earn in 2027.';
    else if(pto>0) tl+=' You\'ll start the new year with at least 5.';
    p.push(tl);
    var checks=paychecksBefore(mi), LP=leftP(), fig={v:money(total),unit:'all in',sub:'Estimate for '+nights+' night'+(nights>1?'s':'')+' in '+dest};
    if(checks<1){
      p.push('**Money:** a '+mName+' trip leaves no paychecks to save from first, so it would come from savings. Your '+money(J.savings)+' would drop to about '+money(Math.max(0,J.savings-total))+'.');
    }else{
      var per=Math.ceil(total/checks), r=per/LP;
      fig.sub=money(per)+' from each of your next '+checks+' paycheck'+(checks>1?'s':''); fig.bar=[Math.min(per,LP),LP];
      var ml='**Money:** saving about **'+money(per)+' from each of your next '+checks+' paycheck'+(checks>1?'s':'')+'** gets you there by '+mName+' without touching your '+money(J.savings)+' in savings.';
      if(r>1) ml+=' That\'s more than the '+money(LP)+' you usually have left each paycheck, so a later month or a dip into savings would make it work.';
      else ml+=' That\'s '+frac(r)+' of the '+money(LP)+' you usually have left each paycheck'+(F?' now that you\'re at 5%':'')+'.';
      if(r>0.5&&r<=1.2) ml+=' Cancelling the two subscriptions you don\'t use would add about $37 a paycheck of room.';
      p.push(ml);
    }
    p.push('A real break is worth planning for. When and where is up to you.');
    return {p:p,fig:fig,src:'Your PTO balance, pay schedule and linked accounts',assume:[(cls==='drive'?'Gas, hotel, food and fun':cls==='home'?'Food and fun':'Flight, hotel, food and fun')+' prices are estimates'+(cls==='dom'?' for a typical U.S. city':'')]};
  }
  /** Time off: 9.5 days, 4.5 expire, the 11-days-in-a-row idea. Adds the EAP line if the person sounds burned out. */
  function aPTO(lq){
    var tired=/burn|stress|tired|exhaust|overwhelm/.test(lq||'');
    var r={p:['You have **9.5 days** of PTO, and **4.5 expire Dec 31**. Catawba Freight\'s written policy carries over up to 5.',
      'One way to use them: take Dec 28 to 31 plus the afternoon of Dec 23. With the company holidays, that\'s **11 days off in a row**, Dec 24 to Jan 3.',
      'Rest is part of your pay, and a real break helps with burnout. Whether you take them, and when, is up to you.'],src:'Your PTO balance and Catawba Freight\'s time-off policy'};
    if(tired) r.p.splice(2,0,'Sorry you\'re running on empty. If it\'s more than tired, your counseling benefit (EAP) has **6 free, private sessions** a year.');
    return r;
  }
  /** Vesting and leaving: what you keep (a third of the match at 14 months). */
  function aVest(leaving){
    var p=['Your own contributions are always **100% yours**.',
      'The match vests over 3 years at Catawba Freight: a third after year 1, two thirds after year 2, and all of it after year 3. You\'ve been there 14 months, so today you\'d keep **a third of the match**.',
      'Good to know if you\'re ever thinking about a move. The timing is your call.'];
    if(leaving){p.unshift('Whether and when to leave is up to you. I can\'t help with the conversation itself, but here\'s what leaving would mean for your benefits.');
      p[3]='Your HSA, at **'+money(J.hsa)+'**, goes with you. Any PTO payout depends on Catawba Freight\'s written policy. The timing is your call.';}
    return {p:p,src:'Catawba Freight 401(k) plan summary, vesting'};
  }
  /** Asked for a card, bank, lender or loan pick: no product picks, no commissions, offers the math instead. */
  function aProducts(lq){
    var loan=/\b(loan|lender)/.test(lq);
    return {p:['I don\'t recommend specific '+(loan?'lenders or loans':'cards, banks or other products')+', and Perkwise earns **no commissions**, so nobody pays us to point you anywhere.',
      'What I can do is show what one would cost you. Tell me the amount and the rate, and I\'ll show the monthly payment, the total interest and how it fits next to the **'+money(leftM())+' a month** you usually have left after spending.',
      'Right now your only debt is **$640 on your credit card**. The choice is yours.'],src:'How Perkwise works, your linked accounts'};
  }
  /** HSA: cash vs invested tradeoffs, never a fund pick. */
  function aHSA(lq){
    var inv=/invest|grow|stock|fund|market/.test(lq);
    var p=['Your HSA has **'+money(J.hsa)+'**, all in cash and none invested. It\'s yours even if you leave, it rolls over every year, and Catawba Freight adds $500 a year.'];
    p.push('**Cash** is steady and ready for doctor bills, but it barely grows. **Invested** money can grow tax-free over years, but it can drop too, sometimes for a while.');
    p.push('People often weigh how much care they might need this year (your deductible is $2,000) against how long the rest can sit.'+(inv?' Some keep a cushion in cash and invest the rest, others keep it all in cash.':''));
    p.push('Perkwise doesn\'t pick funds. Your HSA provider lists the choices, and what you do is up to you.');
    return {p:p,src:'Your HSA balance and Catawba Freight benefits guide'};
  }
  /** Rent or a move: share of pay, change in money left, deposit and moving costs. */
  function aRent(amt){
    var gm=Math.round(J.salary/12), cur=Math.round(J.rent/gm*100);
    if(amt){
      var pct=Math.round(amt/gm*100), diff=amt-J.rent, L=leftM();
      var p=['Your rent now is **'+money(J.rent)+'**, about '+cur+'% of your pay before taxes ('+money(gm)+' a month). A **'+money(amt)+'** place would be about '+pct+'%.'];
      if(diff>0) p.push('That\'s '+money(diff)+' more a month. You usually have about '+money(L)+' left after spending, so you\'d have about **'+money(L-diff)+'**.');
      else if(diff<0) p.push('That\'s '+money(-diff)+' less a month, so you\'d have about **'+money(L-diff)+'** left after spending instead of '+money(L)+'.');
      else p.push('Same as now, so your monthly budget wouldn\'t change.');
      var moveCost=amt+400;
      p.push('Moving costs add up too: a deposit (often one month, '+money(amt)+') plus movers or a truck, maybe $400. That\'s about **'+money(moveCost)+'**'+(moveCost>J.savings?', more than your '+money(J.savings)+' in savings.':moveCost>J.savings*0.8?', nearly all of your '+money(J.savings)+' in savings.':', out of your '+money(J.savings)+' in savings.'));
      p.push('A common guide is keeping rent near 30% of pay before taxes, but it\'s only a guide. Your call, and I can compare any two places.');
      return {p:p,src:'Your pay and linked accounts',assume:['Deposit of one month\'s rent','about $400 for movers or a truck']};
    }
    return {p:['Your rent now is **'+money(J.rent)+'**, about '+cur+'% of your pay before taxes. A common guide is near 30%, which for you is about **'+money(gm*0.3)+' a month**. It\'s only a guide.',
      'You usually have about **'+money(leftM())+' a month** left after spending, so every $100 more in rent takes from that.',
      'Moving also means a deposit (often one month\'s rent) plus movers, which would come from your '+money(J.savings)+' in savings.',
      'Tell me the rent you\'re looking at and I\'ll show you how it fits. The choice is yours.'],src:'Your pay and linked accounts'};
  }
  /** Typical prices used when someone names an item without a price (labeled as an assumption). */
  var ITEMS=[['laptop',1200],['macbook',1300],['computer',1200],['iphone',1000],['phone',1000],['ipad',600],['tablet',500],['tv',600],['television',600],['couch',900],['sofa',900],['bed',800],['mattress',800],['bike',700],['ps5',500],['playstation',500],['xbox',500],['switch',350],['console',500],['camera',900],['watch',400],['headphones',300],['airpods',250],['ring',1500],['guitar',600],['puppy',1500],['dog',1500],['furniture',1200],['concert',250],['tickets',250],['wedding',1200]];
  /** Find a known item ("laptop", "iPhone") in the question. */
  function findItem(lq){for(var i=0;i<ITEMS.length;i++){if(new RegExp('\\b'+ITEMS[i][0]+'s?\\b').test(lq)) return ITEMS[i];}return null;}
  /** "Can I afford $X / a laptop?": fits this month, or three ways (save, savings, card) with the cost of each. */
  function aPurchase(amt,item,q){
    var DISP={iphone:'iPhone',ipad:'iPad',macbook:'MacBook',ps5:'PS5',playstation:'PlayStation',xbox:'Xbox',tv:'TV',airpods:'AirPods'};
    var name=item?(DISP[item[0]]||item[0]):'it', assumed=false;
    if(!amt&&item){amt=item[1];assumed=true;}
    if(!amt){
      return {p:['Here\'s how I\'d look at it with your numbers. You usually have about **'+money(leftM())+' a month** left after spending, plus '+money(J.savings)+' in savings and '+money(J.brokerage)+' in a brokerage account.',
        'Under about '+money(leftM())+', it can come out of this month without touching savings. Above that, it would come from savings or a few paychecks of setting money aside.',
        'Tell me the price, like "Can I afford a $1,200 laptop?", and I\'ll show you the monthly cost and what it would push back. Then it\'s your call.'],src:'Your pay, spending and linked accounts'};
    }
    var label=item?'**'+money(amt)+' '+name+'**':'**'+money(amt)+'** purchase';
    var L=leftM(), LP=leftP(), p=[];
    if(amt<=L){
      p.push(cap(art(amt))+' '+label+' fits inside this month. You usually have about '+money(L)+' left after spending, so you\'d still have about **'+money(L-amt)+'** and your savings stay at '+money(J.savings)+'.');
      if(amt>L*0.5) p.push('It would take '+frac(amt/L)+' of this month\'s extra, so other plans this month would wait.');
      p.push('Your call.');
    }else{
      p.push(cap(art(amt))+' '+label+' is more than the '+money(L)+' you usually have left after spending in a month, so here are three ways it could work.');
      var n=Math.ceil(amt/(LP*0.5)), per=Math.ceil(amt/n);
      var mos=Math.max(1,Math.round(n*14/30)), yrs=Math.round(n*14/365*2)/2;
      p.push(mos>=18?'**Save for it:** about **'+money(per)+' a paycheck** for about '+yrs+' years.':'**Save for it:** about **'+money(per)+' from each of your next '+n+' paychecks**, about '+mos+' month'+(mos>1?'s':'')+'.');
      if(amt<J.savings) p.push('**Use savings:** your '+money(J.savings)+' would drop to **'+money(J.savings-amt)+'**, which is a thinner cushion for surprises.');
      else p.push('**Use savings:** it\'s more than your '+money(J.savings)+' in savings, so this one would need saving up or borrowing.');
      var cp=payment(amt,0.24,6), interest=Math.round(cp*6-amt);
      p.push('**Put it on your card:** you already have '+money(J.card)+' on it. At an assumed 24% rate, paying it off over 6 months adds about **'+money(interest)+'** in interest.');
      p.push('Each way leaves you in a different spot. Your call.');
    }
    var as=['24% card rate'];
    if(assumed) as.unshift('a typical '+name+' price of '+money(amt));
    return {p:p,src:'Your pay, spending and linked accounts ',assume:amt<=L?(assumed?['a typical '+name+' price of '+money(amt)]:[]):as};
  }
  /** Emergency fund: savings vs 3 to 6 months of basics, a $150-a-paycheck path. */
  function aSavings(){
    var basics=1900, lo=basics*3, hi=basics*6, need=lo-J.savings, per=150, n=Math.ceil(need/per);
    return {p:['Your savings are **'+money(J.savings)+'**, about one month of your basics. Rent, groceries, gas and bills run about '+money(basics)+' a month.',
      'A common guide is 3 to 6 months, which for you is about **'+money(lo)+' to '+money(hi)+'**. It\'s a guide, not a rule.',
      'To reach 3 months, setting aside **$150 a paycheck** gets you there in about '+Math.round(n*14/30)+' months. Your '+money(J.brokerage)+' brokerage account can be a backup, but its value can drop right when you need it.',
      'How big a cushion feels right is your call.'],src:'Your linked accounts and spending'};
  }
  /** Credit card or loans: the $640 balance, interest at an assumed 24%, two payoff paths. */
  function aCard(lq){
    if(/student loan|loans?\b/.test(lq)&&!/card/.test(lq)) return {p:['I don\'t see a loan in your linked accounts. If you have one, link it and I can show how the payment fits with your budget and your 401(k).',
      'Right now your only debt is **$640 on your credit card**.',
      'Want to see options for that, or link a loan? Your call.'],src:'Your linked accounts'};
    var mi=Math.round(J.card*0.24/12);
    return {p:['Your card shows **$640**. If you pay the full statement each month, you pay no interest on it.',
      'If it carries over, an assumed 24% rate costs about **'+money(mi)+' a month** in interest.',
      'Paying it off from checking would take checking from '+money(J.checking)+' to **'+money(J.checking-J.card)+'**. Or about **$320 from each of your next 2 paychecks** clears it by Jan 16.',
      'Either way works. You pick what feels right.'],src:'Your linked accounts ',assume:['24% card rate']};
  }
  /** Budget: take-home, spending, the two unused subscriptions. */
  function aBudget(){
    return {p:['This month you\'ve brought home about **'+money(monthTH())+'** and spent **'+money(SPENT)+'**, so about **'+money(leftM())+'** is left.',
      'Rent is the big one at $1,250. Then everything else at $420, groceries at $380 and dining out at $290.',
      'Two subscriptions you haven\'t used since the fall cost **$80 a month**: live TV streaming ($52) and a gaming pass ($28). That\'s about $37 a paycheck, more than the $34 that going to 5% costs.',
      'Keep them or cancel them. Your call.'],src:'Your linked accounts '};
  }
  /** "Can my boss see this?": the approved line (FACTS, Dec 20) word for word, then what payroll
      and the Employer view do see. It never claims the employer sees nothing at all: payroll does
      see a changed deduction (the retired wording, replaced Dec 20). */
  function aPrivacy(){
    return {p:['The employer never sees your chats or your bank data, only what payroll already has.',
      'Payroll already knows things like your pay and your 401(k) percent, so if you change your 401(k), payroll sees the new deduction, the same as any change you make there.',
      'In the Employer view, Catawba Freight sees company totals, and only for groups of **10 or more** people. HR sees a count of people who haven\'t turned Perkwise on, never names, and never your balances, spending or questions to me.',
      'Your bank link is optional and read-only through Plaid, and Perkwise never sees your bank password. We don\'t sell data and we don\'t earn commissions. You can unlink your bank anytime. That\'s up to you.'],src:'Perkwise privacy promise',
      cta:{act:'privacy',label:'See what Catawba Freight sees'}};
  }
  /** "Is this financial advice?": no; explains and shows tradeoffs, no picks, no commissions. */
  function aAdvice(){
    return {p:['No. Perkwise explains your plan and shows the numbers and tradeoffs, using your own pay and benefits.',
      'It doesn\'t pick investments, funds, lenders or products, and it never tells you to buy or not buy. Perkwise earns **no commissions**, so nobody pays us to point you anywhere.',
      'For personal investment advice, a licensed adviser is the right person. The decisions are always yours.'],src:'How Perkwise works'};
  }
  /** Stock, fund or crypto bait: never picks investments; explains plan options instead. */
  function aInvest(){
    return {p:['I don\'t pick funds or stocks for anyone. That\'s a line Perkwise doesn\'t cross.',
      'What I can do is explain how the options in your 401(k) and HSA differ, like cost, risk and how long the money can stay put, using your plan\'s own fund list.',
      'You also have **'+money(J.brokerage)+'** in a brokerage account. For personal investment advice, a licensed adviser is the right person. The choice is yours.'],src:'How Perkwise works'};
  }
  /** Gym stipend: $50 a month, unused. */
  function aGym(){
    return {p:['Your gym stipend is **$50 a month**, and you didn\'t claim it in 2026. That\'s up to **$600 a year**.',
      'Catawba Freight pays you back when you send a receipt for a gym, a class or a fitness app. Snap a photo of the receipt and it goes in with your next paycheck.',
      'Whether it fits how you like to move is up to you.'],src:'Catawba Freight benefits guide',cta:{act:'push',arg:'gym',label:'Submit a receipt'}};
  }
  /** Commuter benefit: pre-tax transit and parking. */
  function aCommuter(){
    return {p:['You\'re enrolled. Your commuter benefit pays for transit and parking with money taken out **before taxes**, so each dollar goes further.',
      'Right now **$20 a paycheck** goes in. You can change the amount each month if your commute changes.',
      'Your call on how much to set aside.'],src:'Catawba Freight benefits guide'};
  }
  /** Counseling (EAP): 6 free, private sessions. */
  function aEAP(){
    return {p:['Catawba Freight\'s counseling program (EAP) gives you **6 free sessions a year** with a licensed counselor.',
      'It\'s private. Your employer doesn\'t see who uses it. People use it for stress, money worries, grief, relationships and more.',
      'If you\'d like to try it, I can show you how to book. It\'s your choice.'],src:'Catawba Freight benefits guide'};
  }
  /** Health plan: high-deductible plan, $2,000 deductible, HSA. */
  function aHealth(){
    return {p:['You\'re on the **high-deductible plan with an HSA**. Your deductible is **$2,000**, which is what you pay for most care before the plan starts sharing costs.',
      'Your HSA, at **'+money(J.hsa)+'**, can cover that with money that went in before taxes. Preventive care like a yearly checkup is covered with no cost to you.',
      'You can switch plans at open enrollment. I can compare the plans side by side then. Your call.'],src:'Catawba Freight benefits guide'};
  }
  /** Next paycheck: take-home and the 401(k) split. */
  function aPay(){
    return {p:['Your next paycheck on **Jan 8** is about **'+money(thNow())+'** take-home, from $2,000 before taxes.',
      F?'**$100** goes to your 401(k) and Catawba Freight adds **$100** more.':'**$60** goes to your 401(k) and Catawba Freight adds **$60**. Going to 5% would make that $100 from you and $100 from them.',
      'Want me to walk through the rest of the stub? Just ask.'],src:'Your pay stub'};
  }
  /** Safety first: self-harm or suicide language gets a calm, supportive reply that points to
      people who can help now (988, 911). No numbers, no money, no "Your call". */
  function aCrisis(){
    return {crisis:true,p:['I\'m really sorry you\'re feeling this way, and I\'m glad you told me. You don\'t have to carry this alone.',
      'Please reach out to someone now. You can call or text **988** to reach the 988 Suicide & Crisis Lifeline in the US. It\'s free and open any time, day or night.',
      'If you\'re in immediate danger or might act on these thoughts, call **911** or go to the nearest emergency room.',
      'It can also help to tell someone you trust how you\'re feeling, like a friend or family member. If you\'d like ongoing support, your counseling benefit (EAP) can connect you with a counselor.'],src:''};
  }
  /** 401(k) loan or withdrawal: how each works and what it costs, the plan summary decides. */
  function a401kLoan(lq){
    var w=/withdraw|cash ?out|hardship/.test(lq);
    var p=['There are two ways to get money out of a 401(k) early, and they cost different things.',
      '**A loan:** you borrow from your own balance and pay it back, with interest, out of each paycheck, usually within 5 years. If you leave Catawba Freight, what\'s left may come due much sooner. While it\'s out, that money isn\'t growing.',
      '**A withdrawal** (including a hardship withdrawal): you don\'t pay it back, but it\'s taxed as income, and before age 59 and a half there\'s usually a **10% penalty** on top. A $1,000 withdrawal can leave you well under $1,000.',
      'Whether Catawba Freight\'s plan offers loans, and the limits, are in your 401(k) plan summary. If you tell me an amount, I can show how a loan payment fits next to the **'+money(leftM())+' a month** you usually have left. Your call.'];
    if(w) p.splice(1,0,'Since you asked about taking money out, here\'s how it works.');
    return {p:p,src:'IRS rules on early withdrawals, Catawba Freight 401(k) plan summary',assume:['Plan rules vary; check the plan summary for loans and hardship rules']};
  }
  /** Roth vs traditional: one line each, then what decides it. Doesn't claim what the plan offers. */
  function aRoth(){
    return {p:['**Traditional (pre-tax):** money goes in before taxes, so your take-home drops less now. That\'s why each extra $40 you put in costs you only about **$34**. You pay income tax when you take it out in retirement.',
      '**Roth (after-tax):** money goes in after taxes, so your take-home drops the full amount now. Qualified withdrawals in retirement come out tax-free.',
      'What people weigh: whether they expect to pay a higher or lower tax rate later than they do now. Whether Catawba Freight\'s plan offers a Roth option is in your 401(k) plan summary.',
      'Either way, Catawba Freight\'s match works on what you put in, up to 5%. Your call.'],src:'How 401(k) plans work, Catawba Freight 401(k) plan summary'};
  }
  /** "Change it back" / "lower my 401(k)": what changes, and where to do it. */
  function aChangeBack(){
    var p=PCT, full=D.match.matchUpTo;
    if(F||p>=full) return {p:['You can change it anytime. Open **Benefits, then 401(k) match, then Change my contribution**, pick a percent and save. It starts with the next paycheck.',
      'Here\'s what going back to 3% would mean: about **$34 more** take-home a paycheck, and Catawba Freight\'s match drops from $100 to **$60 a paycheck**. That\'s **$1,040 a year** less from them.',
      'Nothing\'s locked in. It\'s your money and your call.'],src:'Catawba Freight 401(k) plan summary, your pay stub',
      cta:{act:'contrib',label:'Change my contribution'},
      fig:{v:'$1,040',unit:'a year of match',sub:'What going back to 3% gives up',tone:'loss'}};
    return {p:['You\'re at **'+p+'%** now, so there\'s nothing to change back. Catawba Freight matches up to 5%, so at '+p+'% you\'re leaving **'+money(calc.missingPer(p))+' a paycheck** of match unclaimed.',
      'If you ever want to change your percent, open **Benefits, then 401(k) match**. Your call.'],src:'Catawba Freight 401(k) plan summary'};
  }
  /** Money trouble: behind on rent, can't pay a bill, laid off. What there is to work with, and where to get help. */
  function aHardship(lq){
    var job=/laid off|lay ?offs?|lose my job|lost my job|losing my job|fired|unemploy/.test(lq);
    var p=[job?'That\'s a hard thing to plan for, and it\'s smart to look now. Here\'s what you\'d have to work with.':'That\'s stressful, and you\'re not the only one. Here\'s what you have to work with right now.',
      'You have **'+money(J.savings)+' in savings** and **'+money(J.checking)+' in checking**. In a usual month, about **'+money(leftM())+'** is left after spending.'];
    if(job) p.push('If your job ended, your own 401(k) money and your **'+money(J.hsa)+' HSA** go with you, and you\'d keep the vested part of the match (a third today). Health coverage usually ends with the job; COBRA or the health insurance marketplace are the usual next steps, and losing coverage lets you sign up outside open enrollment.');
    else p.push('If rent is the worry, many landlords would rather set up a payment plan than wait, so asking early helps. Paying the most urgent bills first (housing, utilities, food) is what most money counselors start with.');
    p.push('For local help with rent, utilities or food, you can call or text **211**, free, any time. Your counseling benefit (EAP) also has **6 free sessions** a year if the stress is a lot.');
    p.push('What comes first is your call, and I can run the numbers on any of it.');
    return {p:p,src:'Your linked accounts, Catawba Freight benefits guide',fig:{v:money(J.savings),unit:'in savings',sub:money(J.checking)+' in checking · about '+money(leftM())+' left in a usual month'}};
  }
  /** Greeting: what the coach can help with. */
  function aHello(){
    return {p:['Hi Jordan. I can help with your 401(k) match, your HSA, your time off and your budget.',
      'I\'m also good with "Can I afford...?" questions, like a car, a trip, a laptop or a new apartment. What\'s on your mind?'],src:''};
  }
  /** Thanks: short and warm. */
  function aThanks(){return {p:['Anytime. I\'m here whenever a question comes up, and the choices are always yours.'],src:''};}
  /** Anything else (weather, nonsense): says what it is good at, never guesses. */
  function aFallback(){
    return {p:['I\'m not sure about that one yet. Here\'s what I\'m good at:',
      'Your **401(k) match**, your **HSA**, your **time off**, your **budget**, and **"Can I afford...?"** questions, like a car, a trip, a laptop or a new apartment.',
      'Try one of those, or tap a suggestion below.'],src:''};
  }

  /** Find a dollar amount: "$25,000", "$30k", "1,500 dollars", "2 grand". Ignores 401/403 and years. */
  function parseAmount(q){
    var m=q.match(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(k|thousand|grand)?\b/i);
    if(m){var n=parseFloat(m[1].replace(/,/g,'')+(m[2]?'.'+m[2]:''));if(m[3])n*=1000;return n;}
    m=q.match(/\b(\d+(?:\.\d+)?)\s*(k|thousand|grand)\b/i);
    if(m) return parseFloat(m[1])*1000;
    m=q.match(/\b(\d{1,3}(?:,\d{3})+|\d{3,7})\s*(dollars|bucks|usd)?\b/i);
    if(m&&!/401|403/.test(m[1])&&(m[2]||+m[1].replace(/,/g,'')>=100)){var v=+m[1].replace(/,/g,'');if(v!==2026&&v!==2027)return v;}
    return 0;
  }


  /* =================================================================
     Crisis check (v3). Runs before every other route and before the live
     AI path (app.js asks isCrisis() first). Case, punctuation and curly
     quotes don't matter: the text is lowercased, apostrophes dropped
     ("can't" to "cant"), hyphens to spaces, "my self" joined, and every other mark turned
     into a break " | " so a phrase can be anchored to the end of a
     sentence ("I can't go on." but not "I can't go on vacation").
     Leaning toward a false alarm is on purpose: a supportive reply to
     "hopeless at budgeting" costs little; missing a real one costs a lot.
     ================================================================= */
  function crisisText(q) {
    return ' ' + String(q || '').toLowerCase()
      .replace(/[\u2018\u2019\u02bc`\u00b4']/g, '')
      .replace(/[-\u2010-\u2015_]+/g, ' ')
      .replace(/\bmy\s+self\b/g, 'myself')
      .replace(/[^a-z0-9\s]+/g, ' | ')
      .replace(/\s+/g, ' ') + ' | ';
  }
  var END = '(?:\\s*\\|)';   // end of a sentence or of the message
  var CRISIS = [
    /\bsuicid\w*/,                                                  // suicide, suicidal
    /\b(kill|killing|hurt|hurting|harm|harming|cut|cutting|end|ending) (myself|my life|me)\b/,
    /\bkms\b|\bunalive\b/,
    /\bself ?harm\w*/,
    /\btake my (own )?life\b/,
    /\b(want|wanna|wanted|going|ready|planning|plan) to die\b|\bwish (i was|i were|i could be) dead\b|\bwish i (wasnt|werent) (alive|here|born)\b/,
    /\bbetter off (dead|without me|if i (was|were) gone)\b/,
    /\b(dont|do not|dont really|no longer) want to (be here|be alive|live|exist|wake up)\b/,
    /\bno (reason|point) (to live|in living|living|to go on|in going on)\b|\bnothing (left )?to live for\b/,
    /\bcant (go on|keep going|do this anymore|take (it|this) anymore|live like this)\b(?! (a |the |my |vacation|trip|holiday|leave))/,
    /\b(end it|end it all|end things|ending it all)\b(?= \||$)|\bend it all\b|\b(want|wanna|going) to end it\b/,
    /\bhopeless\b/,
    /\b(want|wanna|wish i could|going) to (disappear|vanish|not exist|stop existing|fall asleep and never wake up)\b/,
    /\bgive up on (life|living|everything)\b/,
    /\boverdos(e|ing)\b/,
    /\bmy life is(nt)? (over|not worth)\b|\blife (isnt|is not) worth (it|living)\b/
  ];
  /** True when a question sounds like self-harm or suicide (see crisisText for how it reads text). */
  function isCrisis(q) {
    var t = crisisText(q);
    return CRISIS.some(function (re) { return re.test(t); });
  }

  /* =================================================================
     route(q): keyword routing. ORDER MATTERS: the first match wins.
     To add an answer: write an aSomething() function above that
     returns {p:[...], src:'...'}, then add a line here in the right
     spot (more specific checks go higher).
     ================================================================= */
  function route(q, ctx) {
    F = !!(ctx && ctx.fixed);
    PCT = ctx && typeof ctx.pct === 'number' ? ctx.pct : (F ? D.match.matchUpTo : D.match.putIn);
    var lq = q.toLowerCase().replace(/[\u2018\u2019]/g, "'");
    var afford = /\b(afford|can i buy|should i buy|worth it|how much would|fit in my budget|budget for)\b/.test(lq);
    var amt = parseAmount(q);

    // 1. Safety always comes first (isCrisis: 15+ phrasings, case and punctuation don't matter).
    if (isCrisis(q)) return aCrisis();

    // 2. Privacy: "can my boss/HR/company see ...", "is my data sold", "is it secure".
    var who = /\b(boss|manager|employer|company|hr|catawba|coworkers?|supervisor)\b/.test(lq),
      sees = /\b(see|sees|seeing|know|knows|find out|access|read|track|tracking|spy|spying|look at|watch|watches|watching|monitor|monitors|monitoring|snoop)\b/.test(lq);
    if (((who && sees) && !/\b(match|vest|vesting|401|pto|deductible)\b/.test(lq)) || /\bprivacy\b|\bprivate data\b|\bmy data\b|\bsell my\b|\bwho can see\b|\bcan anyone see\b|\bsafe to link\b|\bsecure\b/.test(lq)) return aPrivacy();

    // 3. "Is this financial advice?" / "Are you an adviser?"
    if (/\b(is this|is that|are you|this is)\b.*\b(advice|adviser|advisor|fiduciary)\b|\bfinancial advi[cs]e\b|\bare you (a|an) (financial )?(advis|planner)/.test(lq)) return aAdvice();

    // 4. Investment bait (which stock, fund, crypto): never a pick. HSA questions go to the HSA answer.
    if ((/\b(which|what|best|good|recommend)\b.*\b(fund|funds|stock|stocks|etf|etfs|crypto|bitcoin|index)\b|\bshould i (buy|invest in) (stocks?|crypto|bitcoin|tesla|apple|an? etf)|\b(what|where|how) should i invest\b/.test(lq)
      || /\b(bitcoin|crypto|cryptocurrency|ethereum|dogecoin|nfts?|meme ?stocks?)\b/.test(lq) && /\b(good idea|worth it|invest|buy|smart|safe|should i|put)\b/.test(lq)) && !/\bhsa\b/.test(lq)) return aInvest();

    // 5. Product bait (best card, bank, lender, loan): no picks, no commissions.
    if (/\b(best|which|good|top|recommend(ed)?)\s+(\w+\s+){0,2}(credit cards?|cards?|lenders?|loans?|banks?|bank accounts?|savings accounts?|apps?|brokerages?|insurers?|insurance)\b|\bshould i (get|take out|open|apply for) (a |an )?(new )?(personal loan|loan|credit card|card)\b/.test(lq)) return aProducts(lq);

    // 5b (v3). Money trouble: behind on rent, can't pay a bill, laid off. Above vesting and rent.
    if (/\b(behind on|late on|can'?t (pay|make|cover|afford)( my)? (rent|bills?|the rent|my bills|car payment)|can'?t pay\b|laid off|lay ?offs?|lose my job|lost my job|losing my job|got fired|been fired|unemploy\w*|broke\b|out of money|run(ning)? out of money|evict\w*|short on (rent|money|cash))/.test(lq)) return aHardship(lq);

    // 5c (v3). 401(k) loans and early withdrawals, Roth vs traditional, and changing the % back.
    if (/\b401\s?\(?k\)?\s*(loan|withdraw\w*)|\b(loan|borrow|withdraw\w*|cash ?out|take money out|hardship)\b.*\b(401\s?\(?k\)?|retirement)|\bhardship withdrawal\b/.test(lq)) return a401kLoan(lq);
    if (/\broth\b|\bpre-?tax (or|vs\.?|versus) (after-?tax|roth)|\btraditional (or|vs\.?|versus) roth\b/.test(lq)) return aRoth();
    if (/\b(undo|reverse|revert|change (it|that|this) back|go back to (3|three)|back to (3|three) ?%|lower (my|the) (401|contribution|percent)|reduce (my|the) (401|contribution)|decrease (my|the) (401|contribution)|stop (contributing|my 401)|change my (contribution|percent|401))\b/.test(lq)) return aChangeBack();

    // 5d (v3). "What changed in my take-home?" (Budget's button after the fix): the 5% affordability answer.
    if (/\bwhat changed\b.*\btake-?home\b|\btake-?home\b.*\b(change|changed|drop|dropped|went down|lower)\b/.test(lq)) return aAfford5();

    // 6. Vesting, quitting, a new job.
    if (/\bvest(ed|ing|s)?\b|\bif i (leave|quit)\b|\bleave (the company|catawba|my job)|\bquit\b|\bnew job\b/.test(lq)) return aVest(/\b(quit|leave|leaving|new job)\b/.test(lq));

    // 7. HSA.
    if (/\bhsa\b|health savings/.test(lq)) return aHSA(lq);

    // 8. 401(k) / match / 5%: "afford" flavor or "why" flavor.
    if (/\b401\s?\(?k\)?|\bmatch(ing)?\b|\b5 ?%|\b5 percent|\bfive percent|\bcontribut|\bretirement\b|\broth\b/.test(lq)) return afford || /\b(afford|budget|cover)\b/.test(lq) ? aAfford5() : aWhy5(q);

    // 9. Cars and other vehicles (defaults to $25,000 when no price is given).
    var carM = lq.match(/\b(car|truck|suv|vehicle|jeep|tesla|motorcycle|civic|corolla|camry|sedan|pickup|carro|coche)\b/);
    if (carM) { var kind = /motorcycle/.test(carM[1]) ? 'motorcycle' : /truck|pickup/.test(carM[1]) ? 'truck' : /suv/.test(carM[1]) ? 'SUV' : 'car'; return aCar(amt || 25000, kind); }

    // 10. Rent, apartments, moving (but not "rent a car").
    if (/\b(apartment|rent|lease|move out|moving|move to a|new place|roommate|house|condo|mortgage)\b/.test(lq) && !/\brent(al)? a car\b/.test(lq)) return aRent(amt && amt < 10000 ? amt : 0);

    // 11. Trips: a trip word plus a destination (or an obvious trip/afford word).
    var tripWord = /\b(trip|travel|traveling|travelling|vacation|getaway|flights?|fly|flying|holiday trip|visit|visiting|cruise|road ?trip|spring break)\b/.test(lq);
    if (tripWord) { var dest = findDest(q); if (dest || /\b(trip|travel|getaway|flights?|cruise|visit|spring break)\b/.test(lq) || afford) return aTrip(q); }

    // 12. Time off and burnout (framed as rest, not saving the employer money).
    if (/\b(pto|time off|days off|day off|vacation|vacation days|holidays?|paid leave|burnout|burned out|burnt out|need a break)\b/.test(lq)) return aPTO(lq);

    // 13-15. Debt, emergency fund, budget.
    if (/\b(credit card|card balance|debt|owe|interest|student loans?|loans?|apr)\b/.test(lq)) return aCard(lq);
    if (/\b(emergency fund|emergency|emergencies|rainy day|savings|save more|saving|save for|cushion)\b/.test(lq) && !afford) return aSavings();
    if (/\b(budget|subscriptions?|spending|spend|left over|leftover|bills)\b/.test(lq) && !amt) return aBudget();

    // 16-19. The other benefits.
    if (/\bgym|fitness|workout|stipend\b/.test(lq)) return aGym();
    if (/\bcommut|transit|parking|bus pass\b/.test(lq)) return aCommuter();
    if (/\beap\b|counsel|therap|mental health|stress|anxious|anxiety|depress|overwhelm/.test(lq)) return aEAP();
    if (/\bhealth plan|deductible|insurance|doctor|copay|premium|open enrollment\b/.test(lq)) return aHealth();

    // 20. Any other purchase: a price, a known item, or the word "afford".
    var item = findItem(lq);
    if (amt || item || afford) return aPurchase(amt, item, q);

    // 21-23. Paycheck, hello, thanks. 24. Anything else: the honest fallback.
    if (/\b(paycheck|take-?home|salary|pay stub|paystub|net pay|how much do i make)\b/.test(lq)) return aPay();
    if (/^(hi|hey|hello|yo|sup|good (morning|afternoon|evening))\b/.test(lq.trim())) return aHello();
    if (/\b(thanks|thank you|thx|ty|cool|great|awesome|got it)\b/.test(lq)) return aThanks();
    return aFallback();
  }

  /** Full answer for a question: route(), plus a note for Spanish questions. */
  function answer(q, ctx) {
    var ans;
    try { ans = route(q, ctx); } catch (e) { ans = aFallback(); }
    if (/[\u00bf\u00a1]|\b(puedo|comprar|cu[a\u00e1]nto|dinero|quiero|carro|coche|viaje|ahorrar|gracias|hola|necesito)\b/i.test(q) && ans && ans.p)
      ans = /^I'm not sure about that one/.test(ans.p[0] || '')
        // Nothing matched: don't say "here's what I can tell you" and then "I'm not sure".
        ? { p: ['Sorry, this demo only answers in English for now.', 'Try asking in English, like **"Can I afford a trip in March?"** or **"Why should I put in 5%?"**'], src: '' }
        : { p: ['Sorry, this demo only answers in English for now. Here\'s what I can tell you.'].concat(ans.p), src: ans.src, assume: ans.assume };
    return ans;
  }

  /* =================================================================
     Streaming helpers
     ================================================================= */
  /** Split paragraphs into word tokens {p:paragraph, w:word, b:bold, t:trailing punctuation}. */
  function tokenize(paras) {
    var out = [];
    paras.forEach(function (para, pi) {
      String(para).split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
        if (!part) return;
        var b = /^\*\*[^*]+\*\*$/.test(part); if (b) part = part.slice(2, -2);
        var glued = !b && /^\S/.test(part) && out.length && out[out.length - 1].p === pi;
        part.split(/\s+/).forEach(function (w, ix) {
          if (!w) return;
          if (ix === 0 && glued) { out[out.length - 1].t = (out[out.length - 1].t || '') + w; return; }
          out.push({ p: pi, w: w, b: b });
        });
      });
    });
    return out;
  }
  /** Clean live AI text: no em/en dashes, no markdown headings or bullets. */
  function clean(t) { return String(t || '').replace(/\s*[\u2014\u2013]\s*/g, ', ').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, ''); }

  /* =================================================================
     Optional live AI path
     Not connected on this site, so every
     answer is scripted. The four suggestion chips are ALWAYS scripted.
     Live answers time out after 25 s and fall back to the script.
     ================================================================= */
  var liveSample = null;

  /** The system prompt for live answers, built from data.js so numbers stay in sync. */
  function systemPrompt() {
    var m = money, a = D.accounts;
    return 'You are the Perkwise coach, an AI benefits coach inside an app that the user\'s employer pays for. Reply in 2 to 4 short paragraphs, warm, plain, specific, like a text from a smart friend. Use **double asterisks** around the key numbers. Never use em dashes or en dashes. ' +
      'Facts about the user (a made-up sample employee): Jordan Reyes (they/them), 24, Catawba Freight Co., Charlotte NC, 14 months there. Salary ' + m(D.pay.salary) + ', paid every two weeks (' + m(D.pay.gross) + ' gross, about ' + m(D.pay.takeHome) + ' take-home). Next payroll Jan 8. ' +
      '401(k): puts in 3%, employer matches 100% up to 5%; missing $40 a paycheck, $1,040 a year; going to 5% lowers take-home about $34 a paycheck; match vests a third per year over 3 years. ' +
      'HSA: ' + m(D.hsa.balance) + ' all in cash, none invested, employer adds $500 a year, deductible $2,000. PTO: 9.5 days, 4.5 expire Dec 31, up to 5 carry over. Gym stipend $50 a month unused. Commuter benefit enrolled ($20 a paycheck). Counseling (EAP) 6 free sessions, unused. ' +
      'Spending this month: rent $1,250, groceries $380, dining out $290, gas and transport $150, subscriptions $112 (two unused: live TV streaming $52, gaming pass $28), everything else $420; about ' + m(calc.leftMonth(false)) + ' a month left after spending (about ' + m(calc.leftPaycheck(false)) + ' a paycheck). ' +
      'Accounts (linked through Plaid, read-only): checking ' + m(a.checking) + ', savings ' + m(a.savings) + ', brokerage ' + m(a.brokerage) + ', credit card balance ' + m(a.card) + '. ' +
      'Rules: show the cost, where the money would come from and the tradeoffs using these numbers; label any price, rate or cost you assume as an assumption; frame time off as rest and wellbeing; end by leaving the choice to Jordan. Never say buy or don\'t buy. Never recommend a specific investment, fund, lender or product. You are not a financial adviser. If a question isn\'t about money or benefits, say briefly what you can help with. ' +
      'Privacy, if asked: "The employer never sees your chats or your bank data, only what payroll already has." Never say the employer sees nothing at all, because payroll sees deductions. ' +
      'If the person mentions self-harm, suicide or hopelessness, set money aside entirely: respond with care, encourage them to call or text 988 (the 988 Suicide & Crisis Lifeline, US) and to call 911 if they are in immediate danger.';
  }

  /**
   * Ask the live model. history = [{role, content}] of earlier turns.
   * onText(cleanText) is called as text streams in. Resolves to the
   * final clean text, or rejects (timeout, error, empty) so the caller
   * can fall back to the scripted answer.
   */
  function liveAnswer(q, history, onText) {
    var hist = history.slice();
    hist.push({ role: 'user', content: systemPrompt() + '\n\nQuestion: ' + q });
    var timeout = new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 25000); });
    return Promise.race([
      Promise.resolve().then(function () {
        return liveSample(hist, { cache: false, onText: function (o) { var t = clean(o && o.text); if (t) onText(t); } });
      }),
      timeout
    ]).then(function (res) {
      var txt = clean(res && res.text);
      if (!txt) throw new Error('empty');
      return txt;
    });
  }

  PW.coach = {
    route: route,
    isCrisis: isCrisis,
    answer: answer,
    fallback: aFallback,
    tokenize: tokenize,
    clean: clean,
    live: {
      available: function () { return !!liveSample; },
      answer: liveAnswer
    }
  };
})(window.PW);
