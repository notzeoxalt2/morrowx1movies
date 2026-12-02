// Morrow KissKH 2.1.0: exact title/season/episode matching and current public site.
// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// The app runs ~50 providers at once, so extra connections congest the user's line.
// Only TMDB is hedged: a second attempt goes to api.tmdb.org if the first has not answered
// within 2.5 s; TMDB answers are cached per URL. Any other GET/HEAD is sent once, and retried
// once only when the connection failed outright within 1.5 s (refused/reset, not a timeout).
// Media, segment and link-check requests are never duplicated.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 2500;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  function once(url, options) {
    var t0 = Date.now();
    var p;
    try { p = Promise.resolve(base(url, options)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (res) {
      var quickFail = res && !res.status && Date.now() - t0 < 1500 && !/time/i.test(String(res.statusText || ""));
      return quickFail ? Promise.resolve(base(url, options)).catch(function () { return res; }) : res;
    }, function (err) {
      if (Date.now() - t0 < 1500) return base(url, options);
      throw err;
    });
  }
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    if (!(TMDB_RE.test(u) && method === "GET")) return once(url, options);
    var hit = tmdbCache[u];
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
    options = Object.assign({}, options || {});
    options.timeoutMs = Math.min(Number(options.timeoutMs) || 6000, 6000);
    var alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
        resolve(res);
      }
      function start() {
        if (done || started >= 2) return;
        var target = started === 0 ? url : alt;
        started++;
        var p;
        try { p = Promise.resolve(base(target, options)); } catch (e) { p = Promise.reject(e); }
        p.then(function (res) { finish(res, null); }, function (err) { finish(null, err); });
      }
      function finish(res, err) {
        settled++;
        if (done) return;
        if (res && res.status >= 200 && res.status < 400) { win(res); return; }
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
          if (res && res.status) { win(res); return; }
          clearTimeout(timer); start(); return;
        }
        if (settled >= started) { done = true; if (answer) resolve(answer); else reject(lastErr); }
      }
      start();
      timer = setTimeout(start, HEDGE_MS);
    });
  };
  hedged.__morrowHedged = true;
  return hedged;
})(typeof globalThis !== "undefined" ? globalThis.fetch : undefined);
// --- end hedged fetch ---

var _morrowKissConfiguredKey = typeof globalThis.TMDB_API_KEY === 'string' ? globalThis.TMDB_API_KEY.trim() : '';
const _0x41778f=_0x33a8;(function(_0x104ed8,_0x594abf){const _0x19fed8={_0x472805:0x1d9,_0xb7e4e9:0x1e0,_0x427a29:0x1d4},_0x476bef=_0x33a8,_0x125229=_0x104ed8();while(!![]){try{const _0x437ef3=parseInt(_0x476bef(0x1c6))/0x1*(-parseInt(_0x476bef(_0x19fed8._0x472805))/0x2)+-parseInt(_0x476bef(0x1f7))/0x3*(parseInt(_0x476bef(0x1e2))/0x4)+-parseInt(_0x476bef(_0x19fed8._0xb7e4e9))/0x5+parseInt(_0x476bef(0x1ec))/0x6+parseInt(_0x476bef(0x1c4))/0x7*(-parseInt(_0x476bef(0x1c7))/0x8)+-parseInt(_0x476bef(_0x19fed8._0x427a29))/0x9*(-parseInt(_0x476bef(0x1f4))/0xa)+parseInt(_0x476bef(0x1bf))/0xb*(parseInt(_0x476bef(0x1fc))/0xc);if(_0x437ef3===_0x594abf)break;else _0x125229['push'](_0x125229['shift']());}catch(_0x1ad90c){_0x125229['push'](_0x125229['shift']());}}}(_0x211a,0x6f12c));var __defProp=Object['defineProperty'],__getOwnPropSymbols=Object['getOwnPropertySymbols'],__hasOwnProp=Object[_0x41778f(0x1f1)]['hasOwnProperty'],__propIsEnum=Object['prototype'][_0x41778f(0x20b)],__defNormalProp=(_0x59a0ce,_0x203ab7,_0x453c8b)=>_0x203ab7 in _0x59a0ce?__defProp(_0x59a0ce,_0x203ab7,{'enumerable':!![],'configurable':!![],'writable':!![],'value':_0x453c8b}):_0x59a0ce[_0x203ab7]=_0x453c8b,__spreadValues=(_0x2f2a38,_0x20f060)=>{const _0x2edd7a=_0x41778f;for(var _0x9cae8c in _0x20f060||(_0x20f060={}))if(__hasOwnProp[_0x2edd7a(0x1c5)](_0x20f060,_0x9cae8c))__defNormalProp(_0x2f2a38,_0x9cae8c,_0x20f060[_0x9cae8c]);if(__getOwnPropSymbols)for(var _0x9cae8c of __getOwnPropSymbols(_0x20f060)){if(__propIsEnum['call'](_0x20f060,_0x9cae8c))__defNormalProp(_0x2f2a38,_0x9cae8c,_0x20f060[_0x9cae8c]);}return _0x2f2a38;},__async=(_0x56f872,_0x34012e,_0x2aad33)=>{return new Promise((_0x4d738d,_0x2d73c7)=>{const _0x3604de=_0x33a8;var _0x1d9a9b=_0x3bcbc0=>{try{_0x3c5ff5(_0x2aad33['next'](_0x3bcbc0));}catch(_0x569dcc){_0x2d73c7(_0x569dcc);}},_0x47dbf5=_0x1ade28=>{try{_0x3c5ff5(_0x2aad33['throw'](_0x1ade28));}catch(_0x7be24c){_0x2d73c7(_0x7be24c);}},_0x3c5ff5=_0x43e578=>_0x43e578[_0x3604de(0x1e8)]?_0x4d738d(_0x43e578['value']):Promise['resolve'](_0x43e578['value'])[_0x3604de(0x1e9)](_0x1d9a9b,_0x47dbf5);_0x3c5ff5((_0x2aad33=_0x2aad33['apply'](_0x56f872,_0x34012e))['next']());});},KISSKH_BASE=_0x41778f(0x1d5),HEADERS={'User-Agent':'Mozilla/5.0\x20(Windows\x20NT\x2010.0;\x20Win64;\x20x64)\x20AppleWebKit/537.36\x20(KHTML,\x20like\x20Gecko)\x20Chrome/147.0.0.0\x20Safari/537.36','Referer':KISSKH_BASE+'/','Accept':_0x41778f(0x1bd)};function fetchSafe(_0x2081d0){const _0x23b93a={_0x5c3088:0x1bc,_0x2d4f83:0x1d2,_0x49033b:0x1b6,_0x1628c0:0x1cb,_0x3e154f:0x1c1,_0x3a6968:0x1df};return __async(this,arguments,function*(_0xb777,_0x450596={}){const _0x19876f=_0x33a8;try{const _0x733212=0x3a98,_0x57125a=typeof AbortSignal!==_0x19876f(0x1b6)&&AbortSignal[_0x19876f(_0x23b93a._0x5c3088)]?AbortSignal['timeout'](_0x733212):null;let _0x1c4f36={'headers':__spreadValues(__spreadValues({},HEADERS),_0x450596[_0x19876f(_0x23b93a._0x2d4f83)]||{})};if(_0x57125a)_0x1c4f36['signal']=_0x57125a;if(typeof fetchText!==_0x19876f(_0x23b93a._0x49033b)){const _0x3782fc=yield fetchText(_0xb777,_0x1c4f36);return _0x3782fc;}else{const _0x51f075=yield fetch(_0xb777,_0x1c4f36);if(!_0x51f075||!_0x51f075['ok'])return null;return yield _0x51f075[_0x19876f(0x1c3)]();}}catch(_0xe05c4){return console[_0x19876f(_0x23b93a._0x1628c0)](_0x19876f(_0x23b93a._0x3e154f)+_0xe05c4[_0x19876f(_0x23b93a._0x3a6968)]),null;}});}function fetchJsonSafe(_0x2f8a5d){const _0xca9ee0={_0x5d048e:0x1cb};return __async(this,arguments,function*(_0x33a5ba,_0x5cd4e2={}){const _0x3a7fca=_0x33a8,_0x16c93b=yield fetchSafe(_0x33a5ba,_0x5cd4e2);if(!_0x16c93b)return null;try{return JSON[_0x3a7fca(0x1d8)](_0x16c93b);}catch(_0x2d1a6d){return console[_0x3a7fca(_0xca9ee0._0x5d048e)](_0x3a7fca(0x1ea)+_0x2d1a6d['message']),null;}});}function calculateHash(_0x22b07a){const _0x15b925=_0x41778f;let _0x147792=0x0;for(let _0x1b34e8=0x0;_0x1b34e8<_0x22b07a['length'];_0x1b34e8++){_0x147792=(_0x147792<<0x5)-_0x147792+_0x22b07a[_0x15b925(0x206)](_0x1b34e8);}return _0x147792;}function wordsToHex(_0x426b29){let _0x59e3bf='';for(let _0x3f7416=0x0;_0x3f7416<_0x426b29['length'];_0x3f7416++){let _0x2896a2=(_0x426b29[_0x3f7416]>>>0x0)['toString'](0x10);while(_0x2896a2['length']<0x8)_0x2896a2='0'+_0x2896a2;_0x59e3bf+=_0x2896a2;}return _0x59e3bf['toUpperCase']();}function encryptKkeyCustom(_0x59d24b){const _0x2d0ff4={_0xa22b42:0x206,_0x362620:0x1e3},_0x3dbe0f=_0x41778f;let _0x4bfa5d=_0x59d24b,_0x854f35=0x10-_0x59d24b['length']%0x10;for(let _0x2b146c=0x0;_0x2b146c<_0x854f35;_0x2b146c++){_0x4bfa5d+=String['fromCharCode'](_0x854f35);}let _0x294224=[];for(let _0x48a206=0x0;_0x48a206<_0x4bfa5d['length'];_0x48a206+=0x4){_0x294224['push'](_0x4bfa5d[_0x3dbe0f(0x206)](_0x48a206)<<0x18|_0x4bfa5d[_0x3dbe0f(_0x2d0ff4._0xa22b42)](_0x48a206+0x1)<<0x10|_0x4bfa5d['charCodeAt'](_0x48a206+0x2)<<0x8|_0x4bfa5d['charCodeAt'](_0x48a206+0x3));}const _0x48f2d5=[[0x4f6bdaa3,-0x61d07350,0x7f5e722d,-0x61210cec,0x536620a8,-0x32b653e8,-0x4de821cb,0x2cc92d21,-0x73412227,0x41f771c1,-0xc1f500c,-0x20d67d2b,0x2dadde47,0x6c5aaf86,-0x6045ff8e,0x409382a7,-0x6417db2,-0x6a1bd238,0xa5e2dba,0x4acdaf1d,0x54c72698,-0x3edcf4b0,-0x3482d916,-0x7e4f7609,-0x6c9fb16c,0x524345c4,-0x66c19cd2,0x188eead9,-0x351884c7,-0x675bc103,0x19a5dd3,0x1914b70a,-0x4fb1e313,0x28ea2210,0x29707fc3,0x3064c8c9,-0x17593e17,-0x3fb31c07,-0x16c363c6,-0x26a7ab0d,-0x4b793324,0x74ca2f25,-0x62094ce1,0x44aee7ec]];var _0x42c3de=[],_0x545c9f=[],_0x310bd9=[],_0xc76051=[],_0x43db5a=[],_0x1d204f=[];for(let _0x384500=0x0;_0x384500<0x100;_0x384500++)_0x1d204f[_0x384500]=_0x384500<0x80?_0x384500<<0x1:_0x384500<<0x1^0x11b;var _0x1543d8=0x0,_0x123d3b=0x0;for(let _0x4869ad=0x0;_0x4869ad<0x100;_0x4869ad++){var _0x2e903d=_0x123d3b^_0x123d3b<<0x1^_0x123d3b<<0x2^_0x123d3b<<0x3^_0x123d3b<<0x4;_0x2e903d=_0x2e903d>>>0x8^0xff&_0x2e903d^0x63,_0x42c3de[_0x1543d8]=_0x2e903d;var _0x25c18a=_0x1d204f[_0x1543d8],_0x2c1a96=_0x1d204f[_0x1d204f[_0x25c18a]],_0x5bccaa=0x101*_0x1d204f[_0x2e903d]^0x1010100*_0x2e903d;_0x545c9f[_0x1543d8]=_0x5bccaa<<0x18|_0x5bccaa>>>0x8,_0x310bd9[_0x1543d8]=_0x5bccaa<<0x10|_0x5bccaa>>>0x10,_0xc76051[_0x1543d8]=_0x5bccaa<<0x8|_0x5bccaa>>>0x18,_0x43db5a[_0x1543d8]=_0x5bccaa,_0x1543d8?(_0x1543d8=_0x25c18a^_0x1d204f[_0x1d204f[_0x1d204f[_0x2c1a96^_0x25c18a]]],_0x123d3b^=_0x1d204f[_0x1d204f[_0x123d3b]]):_0x1543d8=_0x123d3b=0x1;}_0x48f2d5[_0x3dbe0f(_0x2d0ff4._0x362620)](_0x545c9f),_0x48f2d5[_0x3dbe0f(0x1e3)](_0x310bd9),_0x48f2d5['push'](_0xc76051),_0x48f2d5['push'](_0x43db5a),_0x48f2d5[_0x3dbe0f(0x1e3)](_0x42c3de);const [_0x40bdfc,_0x457201,_0x35bf7e,_0x9a9dc,_0x2de4bf,_0x45ae79]=_0x48f2d5,_0x1a2ddc=[0x1504af3,0x56e619cf,0x2e42bba6,-0x73c08f07];for(let _0x37f332=0x0;_0x37f332<_0x294224['length'];_0x37f332+=0x4){let _0x26e77a=_0x37f332===0x0?_0x1a2ddc:_0x294224[_0x3dbe0f(0x1d0)](_0x37f332-0x4,_0x37f332);for(let _0x7f6614=0x0;_0x7f6614<0x4;_0x7f6614++){_0x294224[_0x37f332+_0x7f6614]^=_0x26e77a[_0x7f6614];}let _0x2ccf00=_0x294224[_0x37f332]^_0x40bdfc[0x0],_0x574a2e=_0x294224[_0x37f332+0x1]^_0x40bdfc[0x1],_0x417cc2=_0x294224[_0x37f332+0x2]^_0x40bdfc[0x2],_0x295407=_0x294224[_0x37f332+0x3]^_0x40bdfc[0x3],_0x4ae57d=0x4;for(let _0xc525f2=0x1;_0xc525f2<0xa;_0xc525f2++){let _0x46a364=_0x457201[_0x2ccf00>>>0x18]^_0x35bf7e[_0x574a2e>>>0x10&0xff]^_0x9a9dc[_0x417cc2>>>0x8&0xff]^_0x2de4bf[0xff&_0x295407]^_0x40bdfc[_0x4ae57d++],_0xc7e5c0=_0x457201[_0x574a2e>>>0x18]^_0x35bf7e[_0x417cc2>>>0x10&0xff]^_0x9a9dc[_0x295407>>>0x8&0xff]^_0x2de4bf[0xff&_0x2ccf00]^_0x40bdfc[_0x4ae57d++],_0x396cca=_0x457201[_0x417cc2>>>0x18]^_0x35bf7e[_0x295407>>>0x10&0xff]^_0x9a9dc[_0x2ccf00>>>0x8&0xff]^_0x2de4bf[0xff&_0x574a2e]^_0x40bdfc[_0x4ae57d++];_0x295407=_0x457201[_0x295407>>>0x18]^_0x35bf7e[_0x2ccf00>>>0x10&0xff]^_0x9a9dc[_0x574a2e>>>0x8&0xff]^_0x2de4bf[0xff&_0x417cc2]^_0x40bdfc[_0x4ae57d++],_0x2ccf00=_0x46a364,_0x574a2e=_0xc7e5c0,_0x417cc2=_0x396cca;}let _0x21d8b1=(_0x45ae79[_0x2ccf00>>>0x18]<<0x18|_0x45ae79[_0x574a2e>>>0x10&0xff]<<0x10|_0x45ae79[_0x417cc2>>>0x8&0xff]<<0x8|_0x45ae79[0xff&_0x295407])^_0x40bdfc[_0x4ae57d++],_0x40ed53=(_0x45ae79[_0x574a2e>>>0x18]<<0x18|_0x45ae79[_0x417cc2>>>0x10&0xff]<<0x10|_0x45ae79[_0x295407>>>0x8&0xff]<<0x8|_0x45ae79[0xff&_0x2ccf00])^_0x40bdfc[_0x4ae57d++],_0x16c28a=(_0x45ae79[_0x417cc2>>>0x18]<<0x18|_0x45ae79[_0x295407>>>0x10&0xff]<<0x10|_0x45ae79[_0x2ccf00>>>0x8&0xff]<<0x8|_0x45ae79[0xff&_0x574a2e])^_0x40bdfc[_0x4ae57d++],_0x5bbf43=(_0x45ae79[_0x295407>>>0x18]<<0x18|_0x45ae79[_0x2ccf00>>>0x10&0xff]<<0x10|_0x45ae79[_0x574a2e>>>0x8&0xff]<<0x8|_0x45ae79[0xff&_0x417cc2])^_0x40bdfc[_0x4ae57d++];_0x294224[_0x37f332]=_0x21d8b1,_0x294224[_0x37f332+0x1]=_0x40ed53,_0x294224[_0x37f332+0x2]=_0x16c28a,_0x294224[_0x37f332+0x3]=_0x5bbf43;}return wordsToHex(_0x294224);}function generateKkey(_0x35d192,_0x3279a3=![]){const _0x569af7={_0x3d8b07:0x1d7,_0xa67c6e:0x1d6,_0x4ee198:0x20e,_0x5a4b36:0x208},_0x19c5ac=_0x41778f,_0x1dedd1='2.8.10',_0x39ad75=_0x19c5ac(_0x569af7._0x3d8b07),_0x1b6079=_0x19c5ac(_0x569af7._0xa67c6e),_0x1a52de='62f176f3bb1b5b8e70e39932ad34a0c7',_0x5d9822='VgV52sWhwvBSf8BsM3BRY9weWiiCbtGp';let _0x2ee56a=['',_0x35d192[_0x19c5ac(0x20e)](),'',_0x19c5ac(0x1f8),_0x1dedd1,_0x3279a3?_0x5d9822:_0x1a52de,_0x39ad75,_0x1b6079,_0x1b6079,_0x1b6079,_0x1b6079,_0x1b6079,_0x1b6079,'00',''];const _0x535119=_0x2ee56a['join']('|'),_0x506ffe=calculateHash(_0x535119);_0x2ee56a['splice'](0x1,0x0,_0x506ffe[_0x19c5ac(_0x569af7._0x4ee198)]());const _0x3e8915=_0x2ee56a[_0x19c5ac(_0x569af7._0x5a4b36)]('|');return encryptKkeyCustom(_0x3e8915);}function _0x33a8(_0x35bb70,_0x4b8d5f){_0x35bb70=_0x35bb70-0x1b6;const _0x211a07=_0x211a();let _0x33a80f=_0x211a07[_0x35bb70];if(_0x33a8['VqWtoQ']===undefined){var _0x2c23c3=function(_0x208386){const _0x151968='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=';let _0x59a0ce='',_0x203ab7='';for(let _0x453c8b=0x0,_0x2f2a38,_0x20f060,_0x9cae8c=0x0;_0x20f060=_0x208386['charAt'](_0x9cae8c++);~_0x20f060&&(_0x2f2a38=_0x453c8b%0x4?_0x2f2a38*0x40+_0x20f060:_0x20f060,_0x453c8b++%0x4)?_0x59a0ce+=String['fromCharCode'](0xff&_0x2f2a38>>(-0x2*_0x453c8b&0x6)):0x0){_0x20f060=_0x151968['indexOf'](_0x20f060);}for(let _0x56f872=0x0,_0x34012e=_0x59a0ce['length'];_0x56f872<_0x34012e;_0x56f872++){_0x203ab7+='%'+('00'+_0x59a0ce['charCodeAt'](_0x56f872)['toString'](0x10))['slice'](-0x2);}return decodeURIComponent(_0x203ab7);};_0x33a8['YGbxbP']=_0x2c23c3,_0x33a8['SSMytj']={},_0x33a8['VqWtoQ']=!![];}const _0x335803=_0x211a07[0x0],_0x1cfabf=_0x35bb70+_0x335803,_0xcd96fa=_0x33a8['SSMytj'][_0x1cfabf];return!_0xcd96fa?(_0x33a80f=_0x33a8['YGbxbP'](_0x33a80f),_0x33a8['SSMytj'][_0x1cfabf]=_0x33a80f):_0x33a80f=_0xcd96fa,_0x33a80f;}var TVDB_API_KEY=_0x41778f(0x1de),_tvdbToken=null;function getTvdbToken(){const _0x30ddf1={_0x55feac:0x1c2,_0x1de595:0x1ef,_0x4b528b:0x202,_0x6366e8:0x1eb};return __async(this,null,function*(){const _0x23e951=_0x33a8;if(_tvdbToken)return _tvdbToken;try{var _0x188f48=yield fetch(_0x23e951(_0x30ddf1._0x55feac),{'method':_0x23e951(_0x30ddf1._0x1de595),'headers':{'Content-Type':_0x23e951(_0x30ddf1._0x4b528b)},'body':JSON[_0x23e951(0x1f3)]({'apikey':TVDB_API_KEY})});if(_0x188f48['ok']){var _0x5c03da=yield _0x188f48['json']();if(_0x5c03da&&_0x5c03da['data']&&_0x5c03da['data'][_0x23e951(_0x30ddf1._0x6366e8)])_tvdbToken=_0x5c03da['data']['token'];}}catch(_0x471c75){}return _tvdbToken;});}function getAbsoluteEpisode(_0x376a58,_0x27fbee,_0x360155,_0x345b65,_0x56116e){const _0x402d65={_0x286f2f:0x1f2,_0x545e08:0x1f5,_0x10ae95:0x1d3,_0x4c9dd3:0x1c8,_0x37fa0e:0x1fa,_0x53a830:0x201,_0x3d09f4:0x1c3,_0x291a26:0x1dc,_0x9cff:0x1f2,_0x46f6d6:0x1fd,_0x3e0662:0x205,_0x45d048:0x1cb,_0x2a4d43:0x203};return __async(this,null,function*(){const _0x1f58cd=_0x33a8;if(_0x27fbee==='movie')return 0x1;let _0x206360=_0x345b65,_0x39d892=null,_0x15c5bc=null;try{const _0x148db5=yield fetchJsonSafe(_0x1f58cd(_0x402d65._0x286f2f)+_0x376a58+_0x1f58cd(0x1e4));_0x148db5&&(_0x39d892=_0x148db5['imdb_id'],_0x15c5bc=_0x148db5[_0x1f58cd(_0x402d65._0x545e08)]);}catch(_0x5547f8){}if(!_0x15c5bc&&_0x56116e)try{console['log']('[KissKH]\x20Searching\x20TVDB\x20for\x20series:\x20'+_0x56116e);const _0x3bf16b=yield getTvdbToken();if(_0x3bf16b){const _0x1769ed=yield fetchJsonSafe('https://api4.thetvdb.com/v4/search?query='+encodeURIComponent(_0x56116e),{'headers':{'Authorization':'Bearer\x20'+_0x3bf16b}});if(_0x1769ed&&_0x1769ed[_0x1f58cd(0x1c8)]){const _0xbabbde=_0x1769ed['data']['find'](_0x40f3f5=>_0x40f3f5[_0x1f58cd(0x1bb)]==='series');if(_0xbabbde){const _0x52834d=_0xbabbde['id']||_0xbabbde[_0x1f58cd(_0x402d65._0x545e08)];_0x52834d&&(_0x15c5bc=parseInt(String(_0x52834d)[_0x1f58cd(0x1ff)](/^series-/,''),0xa),console[_0x1f58cd(0x1cb)]('[KissKH]\x20Resolved\x20TVDB\x20ID\x20'+_0x15c5bc+_0x1f58cd(_0x402d65._0x10ae95)));}}}}catch(_0x3853eb){}if(_0x15c5bc)try{console['log']('[KissKH]\x20Attempting\x20TVDB\x20Math\x20for\x20TVDB:\x20'+_0x15c5bc);const _0x190272=yield getTvdbToken();if(_0x190272){const _0xb78462=yield fetchJsonSafe('https://api4.thetvdb.com/v4/series/'+_0x15c5bc+'/episodes/default?season='+_0x360155,{'headers':{'Authorization':'Bearer\x20'+_0x190272}});if(_0xb78462&&_0xb78462[_0x1f58cd(_0x402d65._0x4c9dd3)]&&_0xb78462[_0x1f58cd(0x1c8)][_0x1f58cd(_0x402d65._0x37fa0e)]){const _0x5bcb12=_0xb78462[_0x1f58cd(_0x402d65._0x4c9dd3)][_0x1f58cd(0x1fa)][_0x1f58cd(0x204)](_0x2ff451=>_0x2ff451['seasonNumber']==_0x360155&&_0x2ff451[_0x1f58cd(0x20f)]==_0x345b65);if(_0x5bcb12&&_0x5bcb12[_0x1f58cd(_0x402d65._0x53a830)])return console['log']('[KissKH]\x20TVDB\x20Math\x20calculated\x20absolute\x20episode:\x20'+_0x5bcb12[_0x1f58cd(0x201)]),_0x5bcb12[_0x1f58cd(_0x402d65._0x53a830)];}}}catch(_0x6c50dd){}if(_0x39d892)try{console['log']('[KissKH]\x20Attempting\x20Regex\x20Math\x20for\x20IMDB:\x20'+_0x39d892);const _0x37013b='https://aiometadata.elfhosted.com/stremio/80d082c4-6e99-4c97-a67d-3d9e242685ce/meta/series/'+_0x39d892+'.json',_0x3615bf=yield fetch(_0x37013b);if(_0x3615bf['ok']){const _0xcdf8ab=yield _0x3615bf[_0x1f58cd(_0x402d65._0x3d09f4)]();let _0x35090b=0x0,_0x3d3a0e=![];const _0x541759=/"season"\s*:\s*(\d+)/g;let _0x358dca;while((_0x358dca=_0x541759[_0x1f58cd(_0x402d65._0x291a26)](_0xcdf8ab))!==null){_0x3d3a0e=!![];const _0x95c870=parseInt(_0x358dca[0x1]);_0x95c870>0x0&&_0x95c870<_0x360155&&_0x35090b++;}if(_0x3d3a0e){let _0x512949=_0x35090b+_0x345b65;return console[_0x1f58cd(0x1cb)]('[KissKH]\x20Regex\x20Math\x20calculated\x20absolute\x20episode:\x20'+_0x512949),_0x512949;}}}catch(_0x3dec97){}try{console['log']('[KissKH]\x20Cinemeta/TVDB\x20failed.\x20Falling\x20back\x20to\x20TMDB\x20math...');const _0x3a11b9=_0x1f58cd(_0x402d65._0x9cff)+_0x376a58+'?api_key=1865f43a0549ca50d341dd9ab8b29f49',_0x1da017=yield fetchJsonSafe(_0x3a11b9,{});if(_0x1da017&&_0x1da017[_0x1f58cd(_0x402d65._0x46f6d6)]){let _0x22faea=0x0;const _0x102c12=_0x1da017['seasons']['filter'](_0x2b0773=>_0x2b0773[_0x1f58cd(0x1ee)]>0x0&&_0x2b0773['season_number']<_0x360155);for(let _0x28b8eb of _0x102c12){_0x22faea+=_0x28b8eb[_0x1f58cd(_0x402d65._0x3e0662)];}return _0x22faea+=_0x345b65,console[_0x1f58cd(_0x402d65._0x45d048)](_0x1f58cd(_0x402d65._0x2a4d43)+_0x22faea),_0x22faea;}}catch(_0x234b8b){}return _0x206360;});}function _0x211a(){const _0x30ee7f=['DhLWzq','DgLTzw91Da','yxbWBgLJyxrPB24VANnVBIWGDgv4Dc9WBgfPBIWGkI8Q','CgfYDca','mti2otrAt3fYBMO','l2fWAs9eCMfTyuXPC3qVrxbPC29Kzs8','zMv0y2HtywzLievYCM9YoIa','Ahr0Chm6lY9HCgK0lNrOzxr2zgiUy29Tl3y0l2XVz2LU','Dgv4Da','mJeXntm3ovz2tvzZuW','y2fSBa','mJu1ndy5qMDZEuT5','ohnkuezzBa','zgf0yq','ic0G','ywjZ','Bg9N','Aw5JBhvKzxm','CMvSzwfZzv9KyxrL','l2fWAs9tDwiV','s2LZC0TiigDLDfn0CMvHBxmGy2fSBgvKoIa','C2XPy2u','l2fWAs9eCMfTyuXPC3qVu2vHCMnOp3e9','AgvHzgvYCW','igzYB20GC2vHCMnO','mZC3nZnZshjYvhm','Ahr0Chm6lY9RAxnZA2GUBMW','A2LZC2TO','ndGZmdiWmq','CgfYC2u','nMPvtLLYDG','zMLYC3rFywLYx2rHDgu','BgvUz3rO','zxHLyW','l2fWAs9eCMfTyuXPC3qVrhjHBweV','nZC3mtqWzMiTzgu5mI00ndbHlwfLyZiTotvLyJuXztjKn2fI','BwvZC2fNzq','mZC2otK1meDlr1jVAG','zxHWB3j0CW','nhbRufzvza','ChvZAa','l2v4DgvYBMfSx2LKCZ9HCgLFA2v5pte4nJvMndnHmdu0ownHntbKmZqXzgq5ywi4yJi5zJq5','B3jPz2LUywXFDgL0Bgu','vxnLCI1bz2vUDa','BgfUza','zg9Uzq','DgHLBG','zMv0y2HkC29Uu2fMzsbqyxjZzsbfCNjVCJOG','Dg9Rzw4','mJK0mteYmNbLu3z4Cq','yMvOyxzPB3jiAw50CW','C2vHC29Ux251BwjLCG','ue9tva','BMfTzq','ChjVDg90ExbL','Ahr0Chm6lY9HCgKUDgHLBw92AwvKyI5VCMCVmY90DI8','C3rYAw5NAwz5','ntaWzLnTD3HZ','DhzKyL9Pza','C3bSAxq','mJy4nJuYn0Lkwxj6qW','BwCZyZnImdrIyq','vgHPCMrqyxj0Eq','zxbPC29Kzxm','w0TPC3nlsf0GrxH0CMfJDgvKievWrgf0ysbMB3iGsuqG','mJu3mtz6rw9fveO','C2vHC29UCW','DgL0Bgu','CMvWBgfJzq','AxnbCNjHEq','ywjZB2X1DgvoDw1Izxi','yxbWBgLJyxrPB24VANnVBG','w0TPC3nlsf0Gve1eqIbdywXJDwXHDgvKigfIC29SDxrLigvWAxnVzgu6ia','zMLUza','zxbPC29Kzv9JB3vUDa','y2HHCKnVzgvbDa','CM91BMq','AM9PBG','vMLKzw8','B3jPz2LUywXFBMfTzq','ChjVCgvYDhLjC0vUDw1LCMfIBgu','w0TPC3nlsf0Gz2v0qwjZB2X1DgvfCgLZB2rLigzHAwXLza','C2vYAwvZ','Dg9tDhjPBMC','BNvTyMvY','Dw5KzwzPBMvK','rMv0y2HPBMCGve1eqJOG','z2v0u3rYzwfTCW','DhjPBq','p2LZCt1MywXZzq'];_0x211a=function(){return _0x30ee7f;};return _0x211a();}function getStreams(_0x3411f4,_0x52e66b,_0x436708,_0x45c632){const _0x403cbe={_0x388941:0x1cb,_0x512637:0x1b7,_0x151138:0x1fe,_0x239a35:0x1f6,_0x43dfcf:0x1cd,_0x36b911:0x1f6,_0xc4d2b7:0x1d1,_0x3d265b:0x1db,_0x1f380f:0x1ca,_0x5c953d:0x1c9,_0x2ce025:0x1cc,_0x1c1682:0x1dd,_0x1559e3:0x20c,_0x38c3ef:0x1fa,_0x3e5173:0x204,_0x58a936:0x1c0,_0x512e3f:0x209,_0x485191:0x1f9,_0x7ed64a:0x1e6,_0x25b9d5:0x1ed,_0xb1c863:0x1e7,_0x406afe:0x1e3};return __async(this,null,function*(){const _0x560832=_0x33a8;let _0x5ec7ea=[];console[_0x560832(_0x403cbe._0x388941)](_0x560832(0x1cf)+_0x3411f4+'\x20'+_0x52e66b);const _0x84538d='https://api.themoviedb.org/3/'+_0x52e66b+'/'+_0x3411f4+'?api_key=1865f43a0549ca50d341dd9ab8b29f49';console['log'](_0x560832(_0x403cbe._0x512637)+_0x84538d);const _0x25cc21=yield fetchJsonSafe(_0x84538d);if(!_0x25cc21)return console['log']('TMDB\x20fetch\x20failed\x20or\x20returned\x20null!'),[];const _0x2f429c=_0x25cc21[_0x560832(_0x403cbe._0x151138)]||_0x25cc21[_0x560832(0x1f0)]||_0x25cc21[_0x560832(0x1e5)]||_0x25cc21[_0x560832(0x20a)],_0x51e879=_0x2f429c[_0x560832(_0x403cbe._0x239a35)](':')[0x0][_0x560832(0x1f6)]('-')[0x0][_0x560832(0x1b9)]();console[_0x560832(0x1cb)]('TMDB\x20Base\x20Title:\x20'+_0x51e879);let _0x49e7a6='';if(_0x25cc21[_0x560832(0x1cd)])_0x49e7a6=_0x25cc21[_0x560832(_0x403cbe._0x43dfcf)][_0x560832(0x1f6)]('-')[0x0];else{if(_0x25cc21['first_air_date'])_0x49e7a6=_0x25cc21[_0x560832(0x1da)][_0x560832(_0x403cbe._0x36b911)]('-')[0x0];}let _0x130d21=KISSKH_BASE+'/api/DramaList/Search?q='+encodeURIComponent(_0x2f429c)+'&type=0',_0x10b507=yield fetchJsonSafe(_0x130d21);(!_0x10b507||!Array['isArray'](_0x10b507)||_0x10b507['length']===0x0)&&(_0x130d21=KISSKH_BASE+_0x560832(_0x403cbe._0xc4d2b7)+encodeURIComponent(_0x51e879)+'&type=0',_0x10b507=yield fetchJsonSafe(_0x130d21));if(!_0x10b507||!Array['isArray'](_0x10b507)||_0x10b507[_0x560832(_0x403cbe._0x3d265b)]===0x0)return[];let _0x434356=null,_0x3a948e=null,_0x1ab80b=null,_0x3b0abe=null;const _0x1a6516=_0x52e66b==='tv'||_0x52e66b===_0x560832(0x20d);for(let _0x2dcdc3=0x0;_0x2dcdc3<_0x10b507['length'];_0x2dcdc3++){let _0xad4610=_0x10b507[_0x2dcdc3],_0x157f10=(_0xad4610[_0x560832(0x1fe)]||'')['toLowerCase'](),_0x2c0fd2=_0x2f429c['toLowerCase'](),_0x19c755=_0x51e879['toLowerCase'](),_0x46a5e1=!![];if(_0x49e7a6){let _0x5a8e1f=_0x157f10['match'](/\((20\d\d|19\d\d)\)/);_0x5a8e1f&&(Math[_0x560832(_0x403cbe._0x1f380f)](parseInt(_0x5a8e1f[0x1])-parseInt(_0x49e7a6))>0x1&&(_0x46a5e1=![]));}if(!_0x46a5e1)continue;if(_0x1a6516&&_0x436708){let _0x4657f3='season\x20'+_0x436708,_0x29bd11=_0x560832(0x1be)+_0x436708,_0x20b753=_0x2c0fd2+'\x20'+_0x436708,_0x25e8c0=_0x2c0fd2+'\x20'+_0x4657f3,_0x575036=_0x2c0fd2+_0x560832(_0x403cbe._0x5c953d)+_0x4657f3,_0x29aff7=_0x2c0fd2+':\x20'+_0x4657f3;if(_0x157f10===_0x20b753||_0x157f10===_0x25e8c0||_0x157f10===_0x575036||_0x157f10===_0x29aff7){_0x434356=_0xad4610;break;}if((_0x157f10['includes'](_0x4657f3)||_0x157f10['includes'](_0x29bd11))&&(_0x157f10['includes'](_0x2c0fd2)||_0x157f10['includes'](_0x19c755))){if(!_0x1ab80b)_0x1ab80b=_0xad4610;}}if(_0x157f10===_0x2c0fd2||_0x157f10===_0x19c755||_0x157f10===_0x2c0fd2+'\x20('+_0x49e7a6+')')_0x3a948e=_0xad4610;else{if(_0x157f10['includes'](_0x2c0fd2)||_0x157f10[_0x560832(_0x403cbe._0x2ce025)](_0x19c755)){if(!_0x3b0abe)_0x3b0abe=_0xad4610;}}}let _0x5d6ae9=_0x434356||_0x3a948e||_0x1ab80b||_0x3b0abe;if(!_0x5d6ae9||!_0x5d6ae9['id'])return[];const _0x4a3f73=_0x5d6ae9['id'],_0x3c4cbb=KISSKH_BASE+_0x560832(_0x403cbe._0x1c1682)+_0x4a3f73+_0x560832(0x1ba),_0x3c374d=yield fetchJsonSafe(_0x3c4cbb);if(!_0x3c374d||!_0x3c374d['episodes']||_0x3c374d[_0x560832(0x1fa)]['length']===0x0)return[];let _0x1e8ba7=null,_0x5f5971=parseInt(_0x45c632);if(_0x1a6516&&_0x436708&&parseInt(_0x436708)>0x1&&_0x5d6ae9===_0x3a948e)try{_0x5f5971=yield getAbsoluteEpisode(_0x3411f4,_0x52e66b,parseInt(_0x436708),parseInt(_0x45c632),_0x2f429c);}catch(_0x1a2423){console[_0x560832(_0x403cbe._0x388941)](_0x560832(_0x403cbe._0x1559e3),_0x1a2423);}_0x1a6516&&_0x45c632?_0x1e8ba7=_0x3c374d[_0x560832(_0x403cbe._0x38c3ef)][_0x560832(_0x403cbe._0x3e5173)](_0x3f137a=>Math[_0x560832(0x207)](_0x3f137a['number']||0x0)===_0x5f5971):_0x1e8ba7=_0x3c374d['episodes'][0x0];if(!_0x1e8ba7||!_0x1e8ba7['id'])return[];const _0x1910e9=_0x1e8ba7['id']['toString'](),_0x5d0fff=generateKkey(_0x1910e9,![]),_0x4e626a=generateKkey(_0x1910e9,!![]),_0x3d5ad2=KISSKH_BASE+_0x560832(_0x403cbe._0x58a936)+_0x1910e9+'.png?err=false&ts=&time=&kkey='+_0x5d0fff,_0xb7076a=yield fetchJsonSafe(_0x3d5ad2);if(_0xb7076a){console['log'](_0x560832(0x1fb)+_0x1910e9+':\x20'+JSON[_0x560832(0x1f3)](_0xb7076a));const _0x33ce47=_0xb7076a[_0x560832(_0x403cbe._0x512e3f)]||_0xb7076a[_0x560832(_0x403cbe._0x485191)];console[_0x560832(0x1cb)]('[KissKH]\x20Selected\x20Video\x20URL:\x20'+_0x33ce47);if(_0x33ce47){const _0x45143c=_0x33ce47['indexOf']('.m3u8')!==-0x1;let _0x1e65ab={'name':'KissKH\x20-\x20Ep\x20'+Math['round'](_0x1e8ba7['number']||0x0),'title':'Auto','size':_0x5d6ae9['title'],'url':_0x33ce47,'quality':'HD'};const _0x42432c={'User-Agent':HEADERS[_0x560832(_0x403cbe._0x7ed64a)],'Referer':KISSKH_BASE+'/','Origin':KISSKH_BASE};_0x45143c?_0x1e65ab[_0x560832(0x1d2)]=_0x42432c:_0x1e65ab[_0x560832(_0x403cbe._0x25b9d5)]={'proxyHeaders':{'request':_0x42432c}},_0x5ec7ea['push'](_0x1e65ab);}}let _0x1ab0ea=[];const _0x1dd961=KISSKH_BASE+_0x560832(0x1ce)+_0x1910e9+'?kkey='+_0x4e626a,_0x50ba98=yield fetchJsonSafe(_0x1dd961);if(_0x50ba98&&Array[_0x560832(0x200)](_0x50ba98))for(const _0x3c5da3 of _0x50ba98){_0x3c5da3['src']&&_0x3c5da3[_0x560832(_0x403cbe._0xb1c863)]&&_0x1ab0ea[_0x560832(_0x403cbe._0x406afe)]({'url':_0x3c5da3['src'],'language':_0x3c5da3[_0x560832(0x1e7)]});}return _0x5ec7ea['length']>0x0&&_0x1ab0ea['length']>0x0&&(_0x5ec7ea[0x0]['subtitles']=_0x1ab0ea),_0x5ec7ea;});}typeof module!==_0x41778f(0x1b6)&&module['exports']?module[_0x41778f(0x1e1)]={'getStreams':getStreams}:global[_0x41778f(0x1b8)]=getStreams;


KISSKH_BASE = 'https://kisskh.co';
HEADERS = { 'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36', Referer:KISSKH_BASE + '/', Accept:'application/json, text/plain, */*' };

async function morrowKissFetch(url, options) {
    let timer;
    try { return await Promise.race([fetch(url, options), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('KissKH request timed out')), 4500); })]); }
    finally { if (timer !== undefined) clearTimeout(timer); }
}
async function morrowKissJson(url) {
    const response = await morrowKissFetch(url, { headers:HEADERS });
    if (!response.ok) throw new Error('KissKH HTTP ' + response.status);
    return response.json();
}
function morrowKissTitle(value) {
    return String(value || '').toLowerCase().replace(/[\s\-_:.,!?'"/()[\]{}]+/g, '');
}
function morrowKissCandidate(row, titles, type, season, year) {
    if (!row || !row.id || !row.title) return false;
    let title = String(row.title).trim();
    const providedYear = title.match(/\((19\d{2}|20\d{2})\)\s*$/);
    if (providedYear) { if (year && Number(providedYear[1]) !== Number(year)) return false; title = title.slice(0, providedYear.index).trim(); }
    const namedSeason = title.match(/(?:\s*[-:]?\s+season\s+)(\d+)\s*$/i);
    if (type === 'tv') {
        if (namedSeason) { if (Number(namedSeason[1]) !== season) return false; title = title.slice(0, namedSeason.index).trim(); }
        else if (season > 1) return false;
    } else if (namedSeason) return false;
    const normalized = morrowKissTitle(title);
    return normalized && titles.some(value => morrowKissTitle(value) === normalized);
}

module.exports.getStreams = async function(id, mediaType, season, episode) {
    const type = mediaType === 'movie' ? 'movie' : mediaType === 'tv' || mediaType === 'series' ? 'tv' : null;
    const tmdbId = String(id || '').replace(/^tmdb:/, '');
    if (!type || !/^\d+$/.test(tmdbId) || Number(tmdbId) < 1 || !_morrowKissConfiguredKey) return [];
    season = Number(season); episode = Number(episode);
    if (type === 'tv' && (!Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1)) return [];
    try {
        const endpoint = 'https://api.themoviedb.org/3/' + type + '/' + tmdbId;
        const metadata = await morrowKissJson(endpoint + '?api_key=' + encodeURIComponent(_morrowKissConfiguredKey));
        if (Number(metadata.id) !== Number(tmdbId) || !(metadata.name || metadata.title)) return [];
        if (type === 'tv') {
            const requested = await morrowKissJson(endpoint + '/season/' + season + '/episode/' + episode + '?api_key=' + encodeURIComponent(_morrowKissConfiguredKey));
            if (Number(requested.season_number) !== season || Number(requested.episode_number) !== episode) return [];
        }
        const titles = Array.from(new Set([metadata.title, metadata.name, metadata.original_title, metadata.original_name].filter(Boolean)));
        const year = String(metadata.release_date || metadata.first_air_date || '').slice(0,4);
        let candidates = [];
        for (const title of titles) {
            const rows = await morrowKissJson(KISSKH_BASE + '/api/DramaList/Search?q=' + encodeURIComponent(title) + '&type=0');
            if (!Array.isArray(rows)) continue;
            candidates = candidates.concat(rows.filter(row => morrowKissCandidate(row,titles,type,season,year)));
            if (candidates.length) break;
        }
        candidates = candidates.filter((row,index,all) => all.findIndex(other => String(other.id) === String(row.id)) === index);
        // A substring or an arbitrary first result cannot establish identity.
        if (candidates.length !== 1) return [];
        const candidate = candidates[0];
        const drama = await morrowKissJson(KISSKH_BASE + '/api/DramaList/Drama/' + candidate.id + '?isq=false');
        if (!drama || String(drama.id) !== String(candidate.id) || !morrowKissCandidate(drama,titles,type,season,year) || !Array.isArray(drama.episodes)) return [];
        const episodes = type === 'tv' ? drama.episodes.filter(row => Number(row.number) === episode) : drama.episodes;
        if (episodes.length !== 1 || !episodes[0].id) return [];
        const episodeId = String(episodes[0].id);
        const video = await morrowKissJson(KISSKH_BASE + '/api/DramaList/Episode/' + episodeId + '.png?err=false&ts=&time=&kkey=' + generateKkey(episodeId,false));
        const url = video && (video.Video || video.ThirdParty);
        if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return [];
        const hls = /\.m3u8(?:$|[?#])/i.test(url), mp4 = /\.mp4(?:$|[?#])/i.test(url);
        if (!hls && !mp4) return [];
        const headers = { 'User-Agent':HEADERS['User-Agent'], Referer:KISSKH_BASE + '/', Origin:KISSKH_BASE };
        const response = await morrowKissFetch(url, { method:hls?'GET':'HEAD', headers });
        if (!response.ok) return [];
        if (hls && !(await response.text()).replace(/^\uFEFF/, '').trimStart().startsWith('#EXTM3U')) return [];
        if (!hls && !/^video\//i.test(response.headers.get('content-type') || '')) return [];
        let subtitles = [];
        try {
            const tracks = await morrowKissJson(KISSKH_BASE + '/api/Sub/' + episodeId + '?kkey=' + generateKkey(episodeId,true));
            if (Array.isArray(tracks)) subtitles = tracks.filter(track => /^https?:\/\//i.test(String(track.src || ''))).map(track => ({ url:track.src, language:track.land || track.language || 'und', name:track.label || track.land || track.language || 'Subtitle', headers:headers }));
        } catch (_) {}
        return [{ name:'KissKH · Direct CDN', title:String(metadata.title || metadata.name) + (type === 'tv' ? ' · S' + season + ' E' + episode : ''), url:url, type:hls?'m3u8':'mp4', quality:'Auto', language:'und', provider:'KissKH', headers:headers, subtitles:subtitles }];
    } catch (_) { return []; }
};

// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) keeps its 480p/360p copies after its better ones; the list is sorted best quality first.
// At most 3 master playlists are read per request, and none when the provider answered within 2.5 s
// (a fast first answer matters more than a label; those streams stay "Auto").
(function () {
  var RANK = { "2160p": 6, "1440p": 5, "1080p": 4, "720p": 3, "480p": 2, "360p": 1 };
  function fromSize(w, h) {
    if (w >= 3200 || h >= 1600) return "2160p";
    if (w >= 2300 || h >= 1300) return "1440p";
    if (w >= 1700 || h >= 950) return "1080p";
    if (w >= 1100 || h >= 650) return "720p";
    if (w >= 760 || h >= 440) return "480p";
    return w || h ? "360p" : "";
  }
  function fromText(text) {
    var s = String(text || "");
    if (/2160p|\b4k\b|\buhd\b/i.test(s)) return "2160p";
    var m = s.match(/\b(1440|1080|720|576|480|360|240)p?\b/i);
    if (m) return m[1] === "576" ? "480p" : m[1] === "240" ? "360p" : m[1] + "p";
    m = s.match(/\b(\d{3,4})x(\d{3,4})\b/);
    return m ? fromSize(Number(m[1]), Number(m[2])) : "";
  }
  function known(q) { return !!RANK[String(q || "").toLowerCase()]; }
  function norm(q) {
    var s = String(q || "").toLowerCase();
    if (RANK[s]) return s;
    var t = fromText(s);
    return t || "";
  }
  function isHls(st) { return /\.m3u8(\?|$)|\/hls|m3u8/i.test(String(st.url || "")) || /m3u8|hls/i.test(String(st.type || "")); }
  function readMaster(st, ms) {
    var timer;
    var f = typeof fetch === "function" ? fetch : (typeof globalThis !== "undefined" ? globalThis.fetch : null);
    if (!f) return Promise.resolve("");
    var req = Promise.resolve(f(st.url, { headers: st.headers || {}, timeoutMs: Math.max(1000, ms) })).then(function (res) {
      return res && res.ok ? res.text() : "";
    }).then(function (text) {
      var best = 0, label = "";
      String(text || "").replace(/RESOLUTION=(\d+)x(\d+)/g, function (_, w, h) {
        var q = fromSize(Number(w), Number(h));
        if ((RANK[q] || 0) > best) { best = RANK[q]; label = q; }
        return _;
      });
      return label;
    }).catch(function () { return ""; });
    return Promise.race([req, new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, ms); })])
      .then(function (v) { clearTimeout(timer); return v; });
  }
  function serverKey(st) {
    return String(st.language || "").toLowerCase() + "|" + String(st.name || "").replace(/\b(2160|1440|1080|720|576|480|360|240)p\b|\b4k\b|\bauto\b|\bhd\b|\bsd\b/gi, "").replace(/[\s·|\-\[\]()]+/g, " ").trim().toLowerCase();
  }
  function fix(list, started) {
    if (!Array.isArray(list) || !list.length) return list;
    var spent = Date.now() - started;
    var budget = spent > 3500 ? 500 : 1000;
    var jobs = [];
    var probes = 0;
    list.forEach(function (st) {
      if (!st || typeof st !== "object") return;
      var q = norm(st.quality);
      if (!q) q = fromText(st.name) || fromText(st.title) || fromText(st.url);
      if (q) { st.quality = q; return; }
      if (isHls(st) && probes < 3 && spent > 2500) {
        probes++;
        jobs.push(readMaster(st, budget).then(function (label) { st.quality = label || "Auto"; }));
      } else {
        st.quality = "Auto";
      }
    });
    return Promise.all(jobs).then(function () {
      var bestBy = {};
      list.forEach(function (st) {
        if (!st || typeof st !== "object") return;
        var k = serverKey(st);
        bestBy[k] = Math.max(bestBy[k] || 0, RANK[st.quality] || 0);
      });
      // Lower-quality copies are kept (listed after the better ones): they are fallbacks that play.
      var kept = list.slice();
      // Best quality first ("Auto" = adaptive, ranked with 1080p); ties keep the provider's order.
      return kept.map(function (st, i) { return { st: st, i: i }; }).sort(function (a, b) {
        var ra = a.st && a.st.quality === "Auto" ? 3.5 : (RANK[a.st && a.st.quality] || 0);
        var rb = b.st && b.st.quality === "Auto" ? 3.5 : (RANK[b.st && b.st.quality] || 0);
        return (rb - ra) || (a.i - b.i);
      }).map(function (x) { return x.st; });
    });
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowQuality) return fn;
    var wrapped = function () {
      var started = Date.now();
      return Promise.resolve(fn.apply(this, arguments)).then(function (list) { return fix(list, started); }).catch(function () { return []; });
    };
    wrapped.__morrowQuality = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();
// --- end quality labels ---

// --- Morrow: Hindi audio label (shared snippet, keep identical across providers) ---
// Puts "(Hindi)" at the front of every stream whose name/title/language says it carries
// Hindi audio, so viewers can spot Hindi links without trying each one.
(function () {
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|🇮🇳|हिन्दी|हिंदी/i;
  function isHindi(stream) {
    if (!stream || typeof stream !== "object") return false;
    var lang = String(stream.language || "").toLowerCase();
    if (lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1) return true;
    return HINDI_RE.test(String(stream.name || "") + " " + String(stream.title || "") + " " + String(stream.description || ""));
  }
  function tag(list) {
    if (!Array.isArray(list)) return list;
    list.forEach(function (stream) {
      if (!isHindi(stream)) return;
      var name = String(stream.name || "");
      if (/^[​‌‍﻿]*\(Hindi\)/.test(name)) return;
      // Keep any leading zero-width sort tag in front.
      stream.name = name.replace(/^([​‌‍﻿]*)/, "$1(Hindi) ");
      if (!stream.language) stream.language = "hi";
    });
    return list;
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowHindi) return fn;
    var wrapped = function () {
      return Promise.resolve(fn.apply(this, arguments)).then(tag);
    };
    wrapped.__morrowHindi = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();

// --- Morrow: play check (shared snippet, keep identical across providers) ---
// Runs last on every stream list:
// 1. Play check (when MORROW_NET_CHECK is true for this provider): open each stream the way the
//    player does, with its own headers: HLS = playlist -> first variant -> first segment; files =
//    128 KB read 1 MB into the file. Dropped: HTTP errors, unreachable hosts, HTML/JSON error
//    pages, image-wrapped segments, ZIP archives, Drive mirrors over quota. Hosts reading under
//    0.2 MB/s stay, listed last. Checks run in parallel and never hold the answer more than
//    1.5 s: a link still being checked then is kept as "unknown", after the checked ones (a
//    Worker file mirror only if nothing checked out).
// 2. Status for the app: behaviorHints.morrowCheck = "ok" (media bytes read), "responds" (the URL
//    answered, media not confirmed) or "unknown" (not checked); behaviorHints.seekable = false
//    when the host ignores byte ranges.
// 3. Seek order: per file, range-capable links first, no-seek links (seekable=false) last, and a
//    no-seek link dropped when a seekable link to the same file answered.
// 4. Clean names (no emoji / "Working" / "Unverified" text, no zero-width sort tags) and a
//    clear Hindi label: "(Hindi) " in front and language "hi" for every stream with Hindi audio
//    (name/title/language, or a Hindi AUDIO rendition in the HLS master when it was read), and
//    for DUAL/MULTI-audio files of a Hindi-original title (TMDB original_language "hi").
var MORROW_NET_CHECK = false; // per provider: network play check on (true) or status/labels only (false)
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var NET = typeof MORROW_NET_CHECK !== "undefined" && MORROW_NET_CHECK === true;
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|हिन्दी|हिंदी/i;
  // Hosts that ignore byte ranges (a Range GET answers 200): the player can't seek or resume.
  var NO_RANGE_RE = /^https:\/\/(video-downloads\.googleusercontent\.com|busycdn\.instadl\.rest)\/|^https:\/\/sun1\.warmsquare\.top\/(?![^?#]*m3u8)/i;
  var CHECK_MS = 1500, SLOW_BPS = 200000, SAMPLE = 131072;
  var inner = module.exports.getStreams;
  function hdrs(stream, extra) {
    var h = {}, src = (stream && stream.headers) || {};
    Object.keys(src).forEach(function (k) { if (src[k] != null && String(src[k]) !== "") h[k] = String(src[k]); });
    if (!Object.keys(h).some(function (k) { return k.toLowerCase() === "user-agent"; })) h["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    return Object.assign(h, extra || {});
  }
  function get(url, headers, ms) { return fetch(url, { headers: headers, timeoutMs: Math.max(800, ms) }); }
  function bytes(res, max) {
    var len = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
    if (res.status === 200 && len > 4 * max) return Promise.resolve(null); // range ignored: don't pull the whole file
    if (typeof res.arrayBuffer === "function") return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return res.text().then(function (t) { var a = new Uint8Array(Math.min(t.length, max)); for (var i = 0; i < a.length; i++) a[i] = t.charCodeAt(i) & 255; return a; });
  }
  // HTTP errors are final; status 0 = no answer: a timeout is "unknown", a refused/unresolvable host is dead.
  function failed(res) {
    if (!res || !res.status) return /timed? ?out/i.test(String(res && res.statusText || "timeout")) ? { state: "unknown" } : { state: "dead" };
    return res.status >= 400 ? { state: "dead" } : null;
  }
  function head(a, n) { var s = ""; for (var i = 0; i < Math.min(n, a.length); i++) s += String.fromCharCode(a[i]); return s; }
  // "bad" = not media a player can read; "" = looks fine (or encrypted, which can't be judged).
  function badBytes(a, ct) {
    if (!a || !a.length) return "empty";
    var s = head(a, 64), t = s.replace(/^[\s﻿]+/, "").toLowerCase();
    if (/^<(!doctype|html|head|body|\?xml(?![\s\S]*mpd))/.test(t) || /^\{\s*"/.test(t) || /^error code/.test(t)) return "html/json";
    if (/^\x89png|^gif8|^\xff\xd8\xff|^bm/.test(s.toLowerCase()) || /^riff....webp/.test(s.toLowerCase())) return "image";
    if (/^pk\x03\x04/.test(s.toLowerCase()) || /zip|x-rar/.test(ct)) return "archive";
    return "";
  }
  function firstUri(text, base) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }), variant = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^#EXT-X-STREAM-INF/.test(lines[i])) variant = true;
      else if (lines[i] && lines[i].charAt(0) !== "#") return { uri: new URL(lines[i], base).toString(), variant: variant };
    }
    return null;
  }
  // -> {state: "ok"|"dead"|"unknown", bps}
  async function check(stream, ms) {
    var t0 = Date.now(), left = function () { return ms - (Date.now() - t0); };
    var url = String(stream.url || "");
    var isHls = /m3u8|hls/i.test(String(stream.type || "")) || /\.m3u8|\/hls|\/playlist|master\.txt|\.txt(\?|$)|m3u8/i.test(url);
    var isDash = /mpd|dash/i.test(String(stream.type || "")) || /\.mpd(\?|$)/i.test(url);
    if (isDash) return { state: "unknown" };
    // Google's generated files ignore byte ranges (a check would pull the whole file); their providers check them.
    if (NO_RANGE_RE.test(url)) return { state: "skip" };
    if (!isHls) {
      // Files: a ranged read 1 MB in (Drive-backed mirrors over quota refuse it; tiny ranges pass).
      var res = await get(url, hdrs(stream, { Range: "bytes=1048576-" + (1048576 + SAMPLE - 1) }), left());
      if (res.status === 416) res = await get(url, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
      if (failed(res)) return failed(res);
      var ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (/text\/html|json/.test(ct)) return { state: "dead" };
      var t1 = Date.now(), body = await bytes(res, SAMPLE);
      if (!body) return { state: "responds", seekable: false };
      if (/^#EXTM3U/.test(head(body, 16).replace(/^[\s﻿]+/, ""))) isHls = true;
      else {
        if (res.status === 206 ? /html\/json|archive/.test(badBytes(body, ct)) : badBytes(body, ct)) return { state: "dead" };
        return { state: "ok", seekable: res.status === 206, bps: body.length / Math.max(0.05, (Date.now() - t0 - Math.min(t1 - t0, 300)) / 1000) };
      }
    }
    var cur = url, text = "", base = url, hindi = false;
    for (var hop = 0; hop < 3; hop++) {
      var r = await get(cur, hdrs(stream), left());
      if (failed(r)) return failed(r);
      base = r.url || cur;
      if ((Number(r.headers.get("content-length")) || 0) > 4 * SAMPLE) return { state: "responds" }; // a file, not a playlist
      text = String(await r.text()).replace(/^[\s﻿]+/, "");
      if (!/^#EXTM3U/.test(text)) return { state: "dead" };
      if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*(LANGUAGE="(hi|hin|hindi)[^"]*"|NAME="[^"]*hindi)/i.test(text)) hindi = true;
      var next = firstUri(text, base);
      if (!next) return { state: "dead" };
      if (!next.variant) break;
      cur = next.uri;
    }
    var seg = firstUri(text, base);
    if (!seg || seg.variant) return { state: "responds", hindi: hindi };
    var mapUri = (text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/) || [])[1];
    var encrypted = /#EXT-X-KEY:METHOD=(AES|SAMPLE)/.test(text);
    var s0 = Date.now();
    var sr = await get(seg.uri, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
    if (failed(sr)) return failed(sr);
    var sct = String(sr.headers.get("content-type") || "").toLowerCase();
    var s1 = Date.now(), sb = await bytes(sr, SAMPLE);
    if (!sb) return { state: "responds", hindi: hindi };
    var bad = badBytes(sb, sct);
    if (bad && !(encrypted && bad !== "empty" && !/html\/json/.test(bad))) return { state: "dead" };
    if (encrypted && bad) return { state: "responds", hindi: hindi };
    if (mapUri) { try { var mr = await get(new URL(mapUri, base).toString(), hdrs(stream), left()); if (failed(mr)) return failed(mr); } catch (e) {} }
    return { state: "ok", hindi: hindi, bps: sb.length / Math.max(0.05, (Date.now() - s0 - Math.min(s1 - s0, 300)) / 1000) };
  }

  // Check marks the providers used to put in names/titles ("✅ Working", "⚠️ Unverified", ...).
  // Emoji/pictographs (incl. flags) are removed from names and titles; plain text stays.
  var EMOJI_RE = /(?:[\u2190-\u21ff\u2300-\u23ff\u2460-\u24ff\u25a0-\u27bf\u2900-\u297f\u2b00-\u2bff\u3297\u3299]|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff])[\ufe0e\ufe0f]?/g;
  function clean(text) {
    return String(text || "").replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/(\s*\|)?\s*(\u2705|\u2611\ufe0f?|\u2714\ufe0f?|\u26a0\ufe0f?)\s*(working|checked|verified|unverified|unchecked)?/gi, function (m, pipe) { return pipe ? "" : " "; })
      .replace(EMOJI_RE, " ").replace(/[\ufe0e\ufe0f]/g, "")
      .replace(/^[ \t]+/gm, "").replace(/[ \t]{2,}/g, " ").replace(/(\|[ \t]*){2,}/g, "| ").replace(/^[ \t]*[|\u2022\u00b7][ \t]*/gm, "")
      .replace(/[ \t]+$/gm, "").replace(/[ \t]*[|\u2022\u00b7]$/gm, "").replace(/[ \t]+$/gm, "").trim();
  }
  // Status when no network check ran here: a provider check mark means the URL answered.
  function hintState(s) {
    var t = String(s.name || "") + " " + String(s.title || "");
    if (/\u2705|\bworking\b|\bchecked\b/i.test(t) && !/unverified|unchecked/i.test(t)) return "responds";
    return "unknown";
  }
  function finish(s, v) {
    var bh = s.behaviorHints = Object.assign({}, s.behaviorHints || {});
    if (!bh.morrowCheck) {
      if (!v) bh.morrowCheck = hintState(s);
      else if (v.state === "ok") bh.morrowCheck = "ok";
      else if (v.state === "responds") bh.morrowCheck = "responds";
      else if (v.state === "skip") bh.morrowCheck = hintState(s) === "responds" ? "responds" : "unknown";
      else bh.morrowCheck = "unknown";
    }
    if (NO_RANGE_RE.test(String(s.url || "")) || (v && v.seekable === false)) bh.seekable = false;
    if (v && v.bps) bh.morrowSpeedMBps = Math.round(v.bps / 1e4) / 100;
    var rawText = String(s.name || "") + " " + String(s.title || "") + " " + String(s.description || "");
    s.name = clean(s.name);
    if (typeof s.title === "string") s.title = clean(s.title);
    if (typeof s.description === "string") s.description = clean(s.description);
    var lang = String(s.language || "").toLowerCase();
    var hindi = (v && v.hindi) || lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1 ||
      HINDI_RE.test(rawText) || /\ud83c\uddee\ud83c\uddf3/.test(rawText);
    if (hindi) {
      if (!/^\(Hindi\)/.test(s.name)) s.name = ("(Hindi) " + s.name.replace(/\s*\(Hindi\)\s*/, " ")).trim();
      s.language = "hi";
    }
    return s;
  }
  // Hindi-original titles: their DUAL/MULTI-audio files carry Hindi even when the name doesn't say it.
  // One small TMDB request per provider call, started in parallel with the provider and cached.
  var ORIG_LANG = {};
  function originalLanguage(args) {
    var id = String(args[0] || "").replace(/^tmdb:/, ""), kind = args[1] === "movie" ? "movie" : "tv";
    if (!/^\d+$/.test(id) || !(args[1] === "movie" || args[1] === "tv" || args[1] === "series")) return Promise.resolve("");
    var key = kind + ":" + id;
    if (!ORIG_LANG[key]) {
      var apiKey = (typeof globalThis !== "undefined" && typeof globalThis.TMDB_API_KEY === "string" && globalThis.TMDB_API_KEY) || "439c478a771f35c05022f9feabcca01c";
      var timer;
      ORIG_LANG[key] = Promise.race([
        Promise.resolve(fetch("https://api.themoviedb.org/3/" + kind + "/" + id + "?api_key=" + apiKey, { timeoutMs: 2500 }))
          .then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { return (j && j.original_language) || ""; }).catch(function () { return ""; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, 2500); })
      ]).then(function (v) { clearTimeout(timer); if (!v) delete ORIG_LANG[key]; return v; });
    }
    return ORIG_LANG[key];
  }
  async function tagHindiOriginal(list, args) {
    var dual = list.filter(function (s) {
      return s && typeof s === "object" && s.language !== "hi" &&
        /\bdual\b|\bmulti\b|dual[-_. ]?audio|multi[-_. ]?audio/i.test(String(s.name || "") + " " + String(s.title || "") + " " + String(s.url || ""));
    });
    if (!dual.length) return list;
    if ((await originalLanguage(args)) !== "hi") return list;
    dual.forEach(function (s) { s.language = "hi"; if (!/^\(Hindi\)/.test(String(s.name || ""))) s.name = ("(Hindi) " + String(s.name || "")).trim(); });
    return list;
  }

  // Seeking: per file, links that honour byte ranges come first (direct/R2/FSL/Pixeldrain, then
  // Worker mirrors), links that ignore ranges (Google "10Gbps" etc., seekable=false) last. A
  // no-seek link is dropped when a seekable link to the same file (same size or file name) answered.
  function fileKey(s) {
    var text = String(s.size || "") + " " + String(s.title || "") + " " + String(s.name || "");
    var m = text.match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    if (m) return "size:" + Number(m[1]).toFixed(1) + m[2].toUpperCase();
    var f = String(s.url || "").split(/[?#]/)[0].split("/").pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return /\.(mkv|mp4|avi|webm)$/i.test(f) ? "file:" + f.toLowerCase() : "";
  }
  function seekTier(s) {
    var bh = s.behaviorHints || {}, url = String(s.url || "");
    if (bh.seekable === false || NO_RANGE_RE.test(url)) return 3;
    if (bh.morrowSlow || /^https?:\/\/[^\/?#]+\.workers\.dev\//i.test(url)) return 2;
    return 1;
  }
  function seekOrder(list) {
    var seekableFiles = {};
    list.forEach(function (s) {
      if (!s || typeof s !== "object") return;
      var bh = s.behaviorHints || {}, k = fileKey(s);
      if (k && seekTier(s) < 3 && (bh.morrowCheck === "ok" || bh.morrowCheck === "responds")) seekableFiles[k] = true;
    });
    var kept = list.filter(function (s) {
      if (!s || typeof s !== "object") return true;
      var k = fileKey(s);
      return !(seekTier(s) === 3 && k && seekableFiles[k]);
    });
    return kept.map(function (s, i) { return { s: s, t: s && typeof s === "object" ? seekTier(s) : 1, i: i }; })
      .sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); }).map(function (o) { return o.s; });
  }
  module.exports.getStreams = async function () {
    var args = Array.prototype.slice.call(arguments);
    // Started alongside the provider (not after it), so a fast answer never waits on TMDB.
    originalLanguage(args).catch(function () { return ""; });
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    if (!NET) return seekOrder(await tagHindiOriginal(list.map(function (s) { return s && typeof s === "object" ? finish(s, null) : s; }), args));
    var ms = CHECK_MS;
    var verdicts = await Promise.all(list.map(function (s) {
      if (!s || !s.url || s.noPlayCheck) return Promise.resolve({ state: "skip" });
      var timer;
      return Promise.race([
        check(s, ms).catch(function () { return { state: "unknown" }; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve({ state: "unknown" }); }, ms); })
      ]).then(function (v) { clearTimeout(timer); return v; });
    }));
    var out = [], anyOk = verdicts.some(function (v) { return v.state === "ok"; });
    list.forEach(function (s, i) {
      var v = verdicts[i];
      if (!s || v.state === "dead") return;
      // Unchecked Drive-index Worker mirrors ("/<hash>::<hash>/") are mostly over quota: keep them only if nothing checked out.
      if (v.state === "unknown" && anyOk && /^https?:\/\/[^\/?#]+\.workers\.dev\/[0-9a-f]{20,}::/i.test(String(s.url))) return;
      if (s.noPlayCheck) delete s.noPlayCheck;
      var slow = v.state === "ok" && v.bps > 0 && v.bps < SLOW_BPS;
      finish(s, v);
      if (slow) {
        s.behaviorHints.morrowSlow = true;
        s.title = String(s.title || "") + (s.title ? "\n" : "") + "Slow host (" + (v.bps / 1e6).toFixed(2) + " MB/s)";
      }
      out.push({ s: s, rank: v.state === "ok" ? (slow ? 2 : 0) : v.state === "unknown" ? 1 : 0.5, i: i });
    });
    out.sort(function (a, b) { return (a.rank - b.rank) || (a.i - b.i); });
    return seekOrder(await tagHindiOriginal(out.map(function (o) { return o.s; }), args));
  };
})();
// --- end play check ---
