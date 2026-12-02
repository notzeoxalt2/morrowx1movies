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

const _0x5096f5=_0x2a84;(function(_0x3941bf,_0x591604){const _0x341f0e=_0x2a84,_0x1cbafa=_0x3941bf();while(!![]){try{const _0x33c0bd=parseInt(_0x341f0e(0x20a))/0x1+parseInt(_0x341f0e(0x21f))/0x2*(parseInt(_0x341f0e(0x211))/0x3)+parseInt(_0x341f0e(0x20b))/0x4+-parseInt(_0x341f0e(0x1c8))/0x5*(parseInt(_0x341f0e(0x1cb))/0x6)+-parseInt(_0x341f0e(0x1d4))/0x7+-parseInt(_0x341f0e(0x1ea))/0x8+parseInt(_0x341f0e(0x22c))/0x9;if(_0x33c0bd===_0x591604)break;else _0x1cbafa['push'](_0x1cbafa['shift']());}catch(_0x1c907d){_0x1cbafa['push'](_0x1cbafa['shift']());}}}(_0x50a4,0x70e4a));var __create=Object[_0x5096f5(0x222)],__defProp=Object['defineProperty'],__defProps=Object[_0x5096f5(0x1c5)],__getOwnPropDesc=Object[_0x5096f5(0x20f)],__getOwnPropDescs=Object[_0x5096f5(0x1d6)],__getOwnPropNames=Object[_0x5096f5(0x206)],__getOwnPropSymbols=Object[_0x5096f5(0x1ca)],__getProtoOf=Object['getPrototypeOf'],__hasOwnProp=Object[_0x5096f5(0x1ef)][_0x5096f5(0x1ee)],__propIsEnum=Object[_0x5096f5(0x1ef)][_0x5096f5(0x1c1)],__defNormalProp=(_0x2f6bc6,_0x4b6353,_0x140ba5)=>_0x4b6353 in _0x2f6bc6?__defProp(_0x2f6bc6,_0x4b6353,{'enumerable':!![],'configurable':!![],'writable':!![],'value':_0x140ba5}):_0x2f6bc6[_0x4b6353]=_0x140ba5,__spreadValues=(_0xe116ae,_0x31f087)=>{const _0x485ac7=_0x5096f5;for(var _0x26c768 in _0x31f087||(_0x31f087={}))if(__hasOwnProp[_0x485ac7(0x1fa)](_0x31f087,_0x26c768))__defNormalProp(_0xe116ae,_0x26c768,_0x31f087[_0x26c768]);if(__getOwnPropSymbols)for(var _0x26c768 of __getOwnPropSymbols(_0x31f087)){if(__propIsEnum[_0x485ac7(0x1fa)](_0x31f087,_0x26c768))__defNormalProp(_0xe116ae,_0x26c768,_0x31f087[_0x26c768]);}return _0xe116ae;},__spreadProps=(_0x29229e,_0xafc651)=>__defProps(_0x29229e,__getOwnPropDescs(_0xafc651)),__copyProps=(_0x4e4855,_0x172aab,_0x3f2bd2,_0x5a288a)=>{const _0x1d640a=_0x5096f5;if(_0x172aab&&typeof _0x172aab===_0x1d640a(0x1e3)||typeof _0x172aab===_0x1d640a(0x201)){for(let _0x2d4dd8 of __getOwnPropNames(_0x172aab))if(!__hasOwnProp[_0x1d640a(0x1fa)](_0x4e4855,_0x2d4dd8)&&_0x2d4dd8!==_0x3f2bd2)__defProp(_0x4e4855,_0x2d4dd8,{'get':()=>_0x172aab[_0x2d4dd8],'enumerable':!(_0x5a288a=__getOwnPropDesc(_0x172aab,_0x2d4dd8))||_0x5a288a[_0x1d640a(0x1f4)]});}return _0x4e4855;},__toESM=(_0x47c598,_0x5847fa,_0x25675a)=>(_0x25675a=_0x47c598!=null?__create(__getProtoOf(_0x47c598)):{},__copyProps(_0x5847fa||!_0x47c598||!_0x47c598[_0x5096f5(0x1df)]?__defProp(_0x25675a,_0x5096f5(0x22a),{'value':_0x47c598,'enumerable':!![]}):_0x25675a,_0x47c598)),__async=(_0x9f583a,_0x2a2a09,_0x5a70eb)=>{return new Promise((_0x2adea4,_0x4691ab)=>{const _0x5cc2bc=_0x2a84;var _0x469cf7=_0x3d6f15=>{const _0x13ac69=_0x2a84;try{_0x5c2342(_0x5a70eb[_0x13ac69(0x1e1)](_0x3d6f15));}catch(_0x5c07f6){_0x4691ab(_0x5c07f6);}},_0x51c245=_0x3ddc9b=>{const _0x271587=_0x2a84;try{_0x5c2342(_0x5a70eb[_0x271587(0x20e)](_0x3ddc9b));}catch(_0x5f2a47){_0x4691ab(_0x5f2a47);}},_0x5c2342=_0x3704b8=>_0x3704b8[_0x5cc2bc(0x1ff)]?_0x2adea4(_0x3704b8[_0x5cc2bc(0x212)]):Promise[_0x5cc2bc(0x21d)](_0x3704b8['value'])['then'](_0x469cf7,_0x51c245);_0x5c2342((_0x5a70eb=_0x5a70eb[_0x5cc2bc(0x228)](_0x9f583a,_0x2a2a09))[_0x5cc2bc(0x1e1)]());});},BASE_URL='https://app.cloud-mb.xyz',TOKEN=_0x5096f5(0x207),APP_ID='com.movieblast',HEADERS={'user-agent':'okhttp/5.0.0-alpha.6','x-request-x':APP_ID},SEARCH_HEADERS=__spreadProps(__spreadValues({},HEADERS),{'hash256':'86dc03244adddb3cbedbf0ae36074a736ee293a64774b18e82a6244eafd0df30','packagename':APP_ID}),SIGN_SECRET=_0x5096f5(0x20d),TMDB_API_KEY=_0x5096f5(0x1d2),TMDB_BASE_URL=_0x5096f5(0x1f0),import_crypto_js=__toESM(require('crypto-js'));function generateSignedUrl(_0x5e4203){const _0x273036=_0x5096f5;try{const _0x56b7f6=new URL(_0x5e4203),_0x1ee493=_0x56b7f6['pathname'],_0x596117=Math[_0x273036(0x1e0)](Date[_0x273036(0x1f8)]()/0x3e8)[_0x273036(0x1d1)](),_0x28999f=import_crypto_js[_0x273036(0x22a)][_0x273036(0x1fb)](_0x1ee493+_0x596117,SIGN_SECRET),_0x5b06cf=import_crypto_js[_0x273036(0x22a)][_0x273036(0x22b)][_0x273036(0x227)][_0x273036(0x1e8)](_0x28999f),_0x99067d=encodeURIComponent(_0x5b06cf);return _0x5e4203+_0x273036(0x1eb)+_0x596117+'-'+_0x99067d;}catch(_0x313287){return console[_0x273036(0x226)](_0x273036(0x21a),_0x313287[_0x273036(0x1dc)]),_0x5e4203;}}function matchQuality(_0x256200){const _0x43bb8e=_0x5096f5;if(!_0x256200)return _0x43bb8e(0x1e6);const _0x3e071e=_0x256200[_0x43bb8e(0x1c9)]();if(_0x3e071e[_0x43bb8e(0x21c)](_0x43bb8e(0x210))||_0x3e071e[_0x43bb8e(0x21c)]('4k'))return'4K';if(_0x3e071e[_0x43bb8e(0x21c)](_0x43bb8e(0x1ed)))return'2K';if(_0x3e071e[_0x43bb8e(0x21c)]('1080'))return _0x43bb8e(0x1cf);if(_0x3e071e['includes'](_0x43bb8e(0x202)))return _0x43bb8e(0x1fd);if(_0x3e071e[_0x43bb8e(0x21c)](_0x43bb8e(0x1d3)))return _0x43bb8e(0x1d8);if(_0x3e071e['includes'](_0x43bb8e(0x1ce)))return _0x43bb8e(0x221);return _0x43bb8e(0x1e6);}function normalizeTitle(_0x22fd67){const _0x8372c6=_0x5096f5;if(!_0x22fd67)return'';return _0x22fd67[_0x8372c6(0x1c9)]()[_0x8372c6(0x1cd)](/\b(the|a|an)\b/g,'')[_0x8372c6(0x1cd)](/[:\-_]/g,'\x20')[_0x8372c6(0x1cd)](/\s+/g,'\x20')[_0x8372c6(0x1cd)](/[^\w\s]/g,'')[_0x8372c6(0x1f5)]();}function getTMDBDetails(_0x3b02bc,_0x53718d){return __async(this,null,function*(){const _0x4303de=_0x2a84,_0xea0646=_0x53718d==='tv'?'tv':_0x4303de(0x214),_0x217bdb=TMDB_BASE_URL+'/'+_0xea0646+'/'+_0x3b02bc+'?api_key='+TMDB_API_KEY,_0x5e2dd7=yield fetch(_0x217bdb,{'method':_0x4303de(0x1d9),'headers':{'Accept':_0x4303de(0x1e9),'User-Agent':_0x4303de(0x219)}});if(!_0x5e2dd7['ok'])throw new Error(_0x4303de(0x1d0)+_0x5e2dd7[_0x4303de(0x1e7)]);const _0x4fcce7=yield _0x5e2dd7[_0x4303de(0x229)](),_0x53021f=_0x53718d==='tv'?_0x4fcce7['name']:_0x4fcce7[_0x4303de(0x213)],_0x3329ed=_0x53718d==='tv'?_0x4fcce7[_0x4303de(0x1f6)]:_0x4fcce7[_0x4303de(0x1fe)],_0x2bc970=_0x3329ed?parseInt(_0x3329ed[_0x4303de(0x1dd)]('-')[0x0]):null;return{'title':_0x53021f,'year':_0x2bc970};});}function calculateTitleSimilarity(_0x59be19,_0x5f4f0f){const _0xca79e1=_0x5096f5,_0x19f894=normalizeTitle(_0x59be19),_0x323850=normalizeTitle(_0x5f4f0f);if(_0x19f894===_0x323850)return 0x1;const _0x3c43cf=_0x19f894['split'](/\s+/)['filter'](_0x1c0bec=>_0x1c0bec[_0xca79e1(0x220)]>0x0),_0x1e0c83=_0x323850[_0xca79e1(0x1dd)](/\s+/)[_0xca79e1(0x223)](_0x419b2e=>_0x419b2e[_0xca79e1(0x220)]>0x0);if(_0x3c43cf['length']===0x0||_0x1e0c83['length']===0x0)return 0x0;const _0x572156=new Set(_0x3c43cf),_0x4cee15=new Set(_0x1e0c83),_0x31e7cf=_0x3c43cf[_0xca79e1(0x223)](_0xdf7475=>_0x4cee15['has'](_0xdf7475)),_0x79f074=new Set([..._0x3c43cf,..._0x1e0c83]);return _0x31e7cf[_0xca79e1(0x220)]/_0x79f074[_0xca79e1(0x1fc)];}function _0x50a4(){const _0x35cd59=['ChjVDg90ExbL','Ahr0Chm6lY9HCgKUDgHLBw92AwvKyI5VCMCVmW','BMfTzq','C2vHC29UCW','zxbPC29Kzv9UDw1Izxi','zw51BwvYywjSzq','DhjPBq','zMLYC3rFywLYx2rHDgu','ig5VDcbMB3vUzc4','BM93','zxbPC29Kzxm','y2fSBa','sg1Hy1niqti1nG','C2L6zq','nZiWCa','CMvSzwfZzv9KyxrL','zg9Uzq','C2vHCMnO','zNvUy3rPB24','nZiW','tw92AwvcBgfZDcaTia','w01VDMLLqMXHC3rDie1HDgnOiezVDw5KoIaI','ig5VDcbMB3vUzcbPBIbtzwfZB24G','z2v0t3DUuhjVCgvYDhLoyw1LCW','AMr2AgHQDJi1nxzNAgHNAgrODMzJAdi1nJu2ntzQAgrJz2HMzgy','iIaO','lcbuExbLoIa','mJy3mdiXs3v5ANPY','mJqZmJe4ogrvCeP4Bq','C2vYDMvY','r0O4CMv5zgfYstDkCwf0oxj2yKfks05rowDznerVrvfgmKG1BMz1stfNAq','DgHYB3C','z2v0t3DUuhjVCgvYDhLezxnJCMLWDg9Y','mJe2ma','nNLAt1nAsa','DMfSDwu','DgL0Bgu','Bw92Awu','iIaOsuq6ia','w01VDMLLqMXHC3rDie5VihzPzgvVigXPBMTZigzVDw5KigLUigrLDgfPBhmU','w01VDMLLqMXHC3rDifn1y2nLC3nMDwXSEsbMB3vUzca','DhLWzq','tw96AwXSys81lJa','w01VDMLLqMXHC3rDievYCM9YigDLBMvYyxrPBMCGC2LNBMvKifvstdO','w01VDMLLqMXHC3rDievWAxnVzguG','Aw5JBhvKzxm','CMvZB2X2zq','DMLKzw9Z','odGYmJuWq05yy1Hm','BgvUz3rO','mZyWCa','y3jLyxrL','zMLSDgvY','w01VDMLLqMXHC3rDifnLyxjJAgLUzYbMB3i6ici','w01VDMLLqMXHC3rDifnLyxjJAcbMywLSzwqGD2L0AcbZDgf0Dxm6ia','zxjYB3i','qMfZzty0','yxbWBhK','ANnVBG','zgvMyxvSDa','zw5J','mtG0nta5mfvIr3rKra','Ahr0Ca','ChjVCgvYDhLjC0vUDw1LCMfIBgu','BwfW','BgfUzW','ihn0CMvHBxmU','zgvMAw5LuhjVCgvYDgLLCW','zMLUza','w01VDMLLqMXHC3rDie5VignVBMzPzgvUDcbTyxrJAgvZigzVDw5KigLUie1VDMLLqMXHC3qU','ntvVBwnTC0C','Dg9mB3DLCKnHC2u','z2v0t3DUuhjVCgvYDhLtEw1IB2XZ','mta4nJC4tLfUr29f','EwvHCG','CMvWBgfJzq','mZyW','mta4mha','ve1eqIbbueKGzxjYB3i6ia','Dg9tDhjPBMC','ndm5yZq3oge3nZfMmZvJmduWmJjMowzLywjJy2eWmwm','ndGW','nteXndK3mfrRv0ruBG','tw92AwvcBgfZDa','z2v0t3DUuhjVCgvYDhLezxnJCMLWDg9YCW','w01VDMLLqMXHC3rDifnLyxnVBIa','ndGWCa','r0vu','C3rHCNrZv2L0Aa','w01VDMLLqMXHC3rDievYCM9YoIa','BwvZC2fNzq','C3bSAxq','Bg9N','x19LC01VzhvSzq','zMXVB3i','BMv4Da','Ahr0Chm6lY8','B2jQzwn0','l2fWAs9ZzwfYy2GV','BgLUAW','vw5RBM93BG','C3rHDhvZ','C3rYAw5NAwz5','yxbWBgLJyxrPB24VANnVBG','ndu1otCYmfj0qwPArW','p3zLCMLMEt0','w01VDMLLqMXHC3rDiezLDgnOAw5Nihn0CMvHBxmGzM9YifrnreiGsuq6ia','mtq0ma','AgfZt3DUuhjVCgvYDhK'];_0x50a4=function(){return _0x35cd59;};return _0x50a4();}function findBestMatch(_0x59dc1f,_0x1fc4dd){const _0x3a7f51=_0x5096f5;if(!_0x1fc4dd||_0x1fc4dd['length']===0x0)return null;let _0xc01b04=null,_0x677343=0x0;for(const _0x25db1d of _0x1fc4dd){let _0x508b5a=calculateTitleSimilarity(_0x59dc1f['title'],_0x25db1d[_0x3a7f51(0x1f1)]);if(_0x59dc1f[_0x3a7f51(0x1cc)]&&_0x25db1d['release_date']){const _0x42406b=parseInt(_0x25db1d[_0x3a7f51(0x1fe)][_0x3a7f51(0x1dd)]('-')[0x0]);if(_0x59dc1f[_0x3a7f51(0x1cc)]===_0x42406b)_0x508b5a+=0.2;}_0x508b5a>_0x677343&&_0x508b5a>0.4&&(_0x677343=_0x508b5a,_0xc01b04=_0x25db1d);}return _0xc01b04;}function _0x2a84(_0x18fa05,_0x4104fd){_0x18fa05=_0x18fa05-0x1c0;const _0x50a433=_0x50a4();let _0x2a84c4=_0x50a433[_0x18fa05];if(_0x2a84['pRCjqs']===undefined){var _0xb8bc4b=function(_0x343e0a){const _0x2f0cd4='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=';let _0x2f6bc6='',_0x4b6353='';for(let _0x140ba5=0x0,_0xe116ae,_0x31f087,_0x26c768=0x0;_0x31f087=_0x343e0a['charAt'](_0x26c768++);~_0x31f087&&(_0xe116ae=_0x140ba5%0x4?_0xe116ae*0x40+_0x31f087:_0x31f087,_0x140ba5++%0x4)?_0x2f6bc6+=String['fromCharCode'](0xff&_0xe116ae>>(-0x2*_0x140ba5&0x6)):0x0){_0x31f087=_0x2f0cd4['indexOf'](_0x31f087);}for(let _0x29229e=0x0,_0xafc651=_0x2f6bc6['length'];_0x29229e<_0xafc651;_0x29229e++){_0x4b6353+='%'+('00'+_0x2f6bc6['charCodeAt'](_0x29229e)['toString'](0x10))['slice'](-0x2);}return decodeURIComponent(_0x4b6353);};_0x2a84['McjafT']=_0xb8bc4b,_0x2a84['nugyjY']={},_0x2a84['pRCjqs']=!![];}const _0x2a2db4=_0x50a433[0x0],_0x42811e=_0x18fa05+_0x2a2db4,_0xce7362=_0x2a84['nugyjY'][_0x42811e];return!_0xce7362?(_0x2a84c4=_0x2a84['McjafT'](_0x2a84c4),_0x2a84['nugyjY'][_0x42811e]=_0x2a84c4):_0x2a84c4=_0xce7362,_0x2a84c4;}function getStreams(_0xe0c8bd,_0xb5223a=_0x5096f5(0x214),_0x674976=null,_0xc1b764=null){return __async(this,null,function*(){const _0x17a8bb=_0x2a84;console[_0x17a8bb(0x1de)](_0x17a8bb(0x1ec)+_0xe0c8bd+_0x17a8bb(0x209)+_0xb5223a);try{const _0x221f1d=yield getTMDBDetails(_0xe0c8bd,_0xb5223a);console[_0x17a8bb(0x1de)](_0x17a8bb(0x224)+_0x221f1d[_0x17a8bb(0x213)]+_0x17a8bb(0x208)+_0x221f1d[_0x17a8bb(0x1cc)]+')');const _0x2a3c18=encodeURIComponent(_0x221f1d[_0x17a8bb(0x213)]),_0xacc299=BASE_URL+_0x17a8bb(0x1e4)+_0x2a3c18+'/'+TOKEN,_0x12ae95=yield fetch(_0xacc299,{'headers':SEARCH_HEADERS});if(!_0x12ae95['ok'])return console['error'](_0x17a8bb(0x225)+_0x12ae95[_0x17a8bb(0x1e7)]),[];const _0x1c34fb=yield _0x12ae95[_0x17a8bb(0x229)](),_0x52d56d=_0x1c34fb[_0x17a8bb(0x200)]||[],_0x31ba54=findBestMatch(_0x221f1d,_0x52d56d);if(!_0x31ba54)return console[_0x17a8bb(0x1de)](_0x17a8bb(0x1c7)),[];const _0x46aff4=_0x31ba54['id'],_0x258a41=_0x31ba54[_0x17a8bb(0x218)][_0x17a8bb(0x1c9)]()[_0x17a8bb(0x21c)]('serie')||_0xb5223a==='tv';console['log'](_0x17a8bb(0x204)+_0x31ba54[_0x17a8bb(0x1f1)]+_0x17a8bb(0x215)+_0x46aff4+')');const _0x3110f7=_0x258a41?'series/show':'media/detail',_0x1daa73=BASE_URL+'/api/'+_0x3110f7+'/'+_0x46aff4+'/'+TOKEN,_0xe0ae2e=yield fetch(_0x1daa73,{'headers':HEADERS});if(!_0xe0ae2e['ok'])return console[_0x17a8bb(0x226)]('[MovieBlast]\x20Detail\x20fetch\x20failed:\x20'+_0xe0ae2e[_0x17a8bb(0x1e7)]),[];const _0x12af3f=yield _0xe0ae2e['json']();let _0x3b8ffb=[];if(_0x258a41){const _0x75890d=_0x12af3f[_0x17a8bb(0x1f2)]||[],_0x4d1f9e=_0x75890d['find'](_0x34150d=>_0x34150d['season_number']==_0x674976);if(_0x4d1f9e){const _0x1a67f7=(_0x4d1f9e[_0x17a8bb(0x1f9)]||[])[_0x17a8bb(0x1c6)](_0x3f7514=>_0x3f7514[_0x17a8bb(0x1f3)]==_0xc1b764);_0x1a67f7?_0x3b8ffb=_0x1a67f7[_0x17a8bb(0x21e)]||[]:console['log'](_0x17a8bb(0x21b)+_0xc1b764+_0x17a8bb(0x205)+_0x674976+'.');}else console['log'](_0x17a8bb(0x1d7)+_0x674976+_0x17a8bb(0x1f7));}else _0x3b8ffb=_0x12af3f[_0x17a8bb(0x21e)]||[];if(_0x3b8ffb['length']===0x0)return console[_0x17a8bb(0x1de)](_0x17a8bb(0x216)),[];const _0x4aa62b=_0x3b8ffb[_0x17a8bb(0x1c2)](_0x553e51=>{const _0x2c50e4=_0x17a8bb,_0x3884ed=_0x553e51[_0x2c50e4(0x1e5)];if(!_0x3884ed)return null;const _0x4ae398=_0x3884ed[_0x2c50e4(0x1da)](_0x2c50e4(0x1c0))?_0x3884ed:_0x2c50e4(0x1e2)+_0x3884ed,_0x57c144=generateSignedUrl(_0x4ae398);return{'name':_0x2c50e4(0x1d5),'title':_0x2c50e4(0x203)+_0x553e51[_0x2c50e4(0x20c)]+'\x20('+(_0x553e51[_0x2c50e4(0x1c3)]||'EN')+')','url':_0x57c144,'quality':matchQuality(_0x553e51[_0x2c50e4(0x20c)]),'headers':{'User-Agent':'MovieBlast','Referer':_0x2c50e4(0x1d5),'x-request-x':'com.movieblast'},'provider':'movieblast'};})['filter'](_0x29d247=>_0x29d247!==null);return console['log'](_0x17a8bb(0x217)+_0x4aa62b[_0x17a8bb(0x220)]+_0x17a8bb(0x1c4)),_0x4aa62b;}catch(_0x2f009b){return console[_0x17a8bb(0x226)](_0x17a8bb(0x1db)+_0x2f009b[_0x17a8bb(0x1dc)]),[];}});}module['exports']={'getStreams':getStreams};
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
var MORROW_NET_CHECK = true; // per provider: network play check on (true) or status/labels only (false)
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
