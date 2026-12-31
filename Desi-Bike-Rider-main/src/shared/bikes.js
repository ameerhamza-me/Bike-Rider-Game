// Stable ownership IDs and prices match the existing cloud catalog.
// Speeds are arcade game stats, not specifications of real motorcycles.
export const BIKES = [
 {id:"classic70",name:"Gully Starter",type:"Free utility commuter",cost:0,body:"utility",tank:.79,tyre:.78,accel:1,grip:1,brake:1,handling:1,top:125,boost:175,paint:"#427167",trim:"#b3b9b7",engine:1,detail:"Narrow utility tank · chrome rack · wire wheels"},
 {id:"street125",name:"City Sprint",type:"Free city roadster",cost:0,body:"standard",tank:.94,tyre:.94,accel:1.02,grip:1.025,brake:1.03,handling:1.02,top:125,boost:175,paint:"#345d91",trim:"#414a50",engine:1.08,detail:"Angular tank · rectangular light · cast wheels"},
 {id:"trail150",name:"Trail Scout",type:"Free trail bike",cost:0,body:"trail",tank:.88,tyre:1.05,accel:.98,grip:1.04,brake:1.02,handling:1.04,top:125,boost:175,paint:"#8a9a45",trim:"#48513c",engine:.94,detail:"Raised fenders · off-road tyres · engine guard"},
 {id:"cafe160",name:"Desi 70",type:"Classic Pakistani-style commuter",cost:250,body:"commuter70",tank:.84,tyre:.86,accel:1.06,grip:1.07,brake:1.06,handling:1.05,top:130,boost:180,paint:"#c7232e",trim:"#e0dcd4",engine:1.15,detail:"Rounded chrome lamp · slim red tank · long flat seat"},
 {id:"roadster200",name:"Desi 125",type:"Muscular Pakistani-style commuter",cost:450,body:"commuter125",tank:1.12,tyre:1.03,accel:1.10,grip:1.10,brake:1.10,handling:1.06,top:138,boost:188,paint:"#ad1d26",trim:"#d2d8db",engine:.87,detail:"Bigger teardrop tank · squared lamp · chrome exhaust"},
 {id:"scramble220",name:"Scrambler 220",type:"Rugged scrambler",cost:700,body:"scrambler",tank:1.08,tyre:1.20,accel:1.15,grip:1.14,brake:1.13,handling:1.08,top:145,boost:195,paint:"#b09559",trim:"#4c4e43",engine:.82,detail:"High twin pipes · ribbed seat · chunky tyres"},
 {id:"cruise300",name:"Cruiser 300",type:"Low-slung cruiser",cost:1000,body:"cruiser",tank:1.32,tyre:1.32,accel:1.19,grip:1.18,brake:1.16,handling:1.09,top:152,boost:204,paint:"#24282f",trim:"#d9d9d2",engine:.70,detail:"Long stretched tank · low seat · twin chrome pipes"},
 {id:"sport350",name:"Sport 350",type:"Street sport",cost:1400,body:"sport",tank:1.15,tyre:1.26,accel:1.24,grip:1.22,brake:1.20,handling:1.12,top:160,boost:214,paint:"#1c66bd",trim:"#eff1ec",engine:1.30,detail:"Aerodynamic nose · split headlights · sport tail"},
 {id:"rally450",name:"Rally 450",type:"Adventure rally",cost:1900,body:"rally",tank:1.22,tyre:1.33,accel:1.29,grip:1.26,brake:1.24,handling:1.15,top:168,boost:224,paint:"#e09130",trim:"#e8e0cd",engine:.99,detail:"Tall windscreen · side shrouds · reinforced skid plate"},
 {id:"phantom600",name:"Phantom 600",type:"Performance naked",cost:2600,body:"naked",tank:1.38,tyre:1.47,accel:1.34,grip:1.30,brake:1.28,handling:1.18,top:175,boost:232,paint:"#455160",trim:"#a8c0d1",engine:1.45,detail:"Exposed frame · angular LED face · wide cast wheels"},
 {id:"thunder900",name:"Thunder 900",type:"Track-inspired superbike",cost:3500,body:"superbike",tank:1.29,tyre:1.52,accel:1.40,grip:1.36,brake:1.34,handling:1.22,top:180,boost:240,paint:"#dbb129",trim:"#242b32",engine:1.62,detail:"Full sculpted race fairing · winglets · upswept tail"}
];
export const getBike=id=>BIKES.find(b=>b.id===id)||BIKES[0];
export const bikePerformance=(id,equal=false)=>equal?BIKES[0]:getBike(id);
export function ownsBike(wallet,id){const b=BIKES.find(b=>b.id===id);return !!b&&(!b.cost||(wallet?.bikes||[]).includes(id));}
export function buyBike(wallet,id){
 const b=BIKES.find(b=>b.id===id);
 if(!b)return {ok:false,wallet};
 if(ownsBike(wallet,id))return {ok:true,wallet};
 if((wallet.cash||0)<b.cost)return {ok:false,wallet};
 return {ok:true,wallet:{...wallet,cash:wallet.cash-b.cost,bikes:[...(wallet.bikes||[]),id]}};
}
