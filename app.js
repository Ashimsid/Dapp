const SEPOLIA = "0xF97865eC1b85D265e5c404267A09026A4eb81c9C";
const ABI = [
  "function sign(string message)",
  "function total() view returns (uint256)",
  "function getEntries(uint256 offset,uint256 limit) view returns (tuple(address author,string message,uint64 timestamp)[])"
];
const $ = id => document.getElementById(id);
const RPC = "https://ethereum-sepolia-rpc.publicnode.com";
let provider, signer, account, contract, reader, addr = CONTRACT_ADDRESS;

try { const s = localStorage.getItem("ca"); if (!addr && s) addr = s; } catch (e) {}

function status(msg, cls){ const s=$("status"); s.textContent=msg||""; s.className=cls||""; }
function short(a){ return a.slice(0,6)+"…"+a.slice(-4); }
function hue(a){ return parseInt(a.slice(2,8),16)%360; }

function renderCA(){
  const ok = addr && /^0x[0-9a-fA-F]{40}$/.test(addr);
  const d=$("ca-display");
  d.textContent = ok ? addr : "Contract address not set yet";
  d.className = ok ? "" : "empty";
  $("ca-copy").hidden = !ok;
  $("ca-link").hidden = !ok;
  if (ok) $("ca-link").href = "https://sepolia.etherscan.io/address/"+addr;
  $("ca-setter").hidden = CONTRACT_ADDRESS !== "" && ok;
  return ok;
}

async function connect(){
  if (!window.ethereum) return status("No wallet found. Install MetaMask or another browser wallet.","bad");
  try{
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts",[]);
    let chain = await provider.send("eth_chainId",[]);
    if (chain !== SEPOLIA){
      try { await provider.send("wallet_switchEthereumChain",[{chainId:SEPOLIA}]); }
      catch(e){ status("Please switch your wallet to the Sepolia network.","bad"); }
      chain = await provider.send("eth_chainId",[]);
      provider = new ethers.BrowserProvider(window.ethereum);
    }
    signer = await provider.getSigner();
    account = await signer.getAddress();
    $("who").textContent = short(account);
    $("net").textContent = chain === SEPOLIA ? "Sepolia" : "Wrong network";
    $("connect").textContent = short(account);
    setup();
  }catch(e){ status(e.shortMessage||e.message||"Connection failed","bad"); }
}

function setup(){
  if (!renderCA()) { $("sign").disabled = true; return; }
  // read-only connection: lets anyone see entries without a wallet
  reader = new ethers.Contract(addr, ABI, new ethers.JsonRpcProvider(RPC));
  if (signer) { contract = new ethers.Contract(addr, ABI, signer); $("sign").disabled = false; }
  load();
}

async function load(){
  if (!reader) return;
  try{
    const n = await reader.total();
    $("total").textContent = n.toString();
    const count = Number(n), limit = 25, offset = Math.max(0, count-limit);
    const rows = count ? await reader.getEntries(offset, limit) : [];
    const list = $("list"); list.textContent = "";
    if (!rows.length){ list.innerHTML = '<div class="empty-state">No signatures yet – be the first.</div>'; return; }
    [...rows].reverse().forEach(r=>{
      const el=document.createElement("div"); el.className="entry";
      const meta=document.createElement("div"); meta.className="meta";
      const av=document.createElement("span"); av.className="av";
      av.style.background="linear-gradient(135deg,hsl("+hue(r.author)+",70%,60%),hsl("+((hue(r.author)+60)%360)+",70%,50%))";
      const t=document.createElement("span");
      t.textContent = short(r.author)+" · "+new Date(Number(r.timestamp)*1000).toLocaleString();
      meta.append(av,t);
      const m=document.createElement("div"); m.className="msg"; m.textContent=r.message;
      el.append(meta,m); list.append(el);
    });
  }catch(e){ status("Couldn’t read the contract. Check the address and that you’re on Sepolia.","bad"); }
}

async function sign(){
  const msg = $("text").value.trim();
  if (!msg) return status("Write a message first.","bad");
  try{
    $("sign").disabled = true; status("Confirm the transaction in your wallet…");
    const tx = await contract.sign(msg);
    status("Waiting for confirmation…");
    await tx.wait();
    $("text").value=""; $("len").textContent="0";
    status("Signed! Your message is on-chain.","ok");
    await load();
  }catch(e){ status(e.shortMessage||e.reason||e.message||"Transaction failed","bad"); }
  $("sign").disabled = false;
}

$("connect").onclick = connect;
$("sign").onclick = sign;
$("refresh").onclick = load;
$("text").oninput = e => $("len").textContent = e.target.value.length;
$("ca-copy").onclick = async () => { try{ await navigator.clipboard.writeText(addr); status("Address copied.","ok"); }catch(e){} };
$("ca-save").onclick = () => {
  const v = $("ca-input").value.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(v)) return status("That doesn’t look like a valid address.","bad");
  addr = v; try{ localStorage.setItem("ca", v); }catch(e){}
  status("Address saved.","ok"); setup();
};
if (window.ethereum){
  window.ethereum.on?.("chainChanged", ()=>location.reload());
  window.ethereum.on?.("accountsChanged", ()=>location.reload());
}
renderCA();
setup();
