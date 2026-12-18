'use strict';
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const r0 = n => Math.round(n).toLocaleString('en-GB');
const r1 = n => (Math.round(n * 10) / 10).toLocaleString('en-GB');
const pad = n => String(n).padStart(2, '0');
const dkey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseKey = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return dkey(d); };
const today = () => dkey(new Date());
const weekStart = k => addDays(k, -((parseKey(k).getDay() + 6) % 7));
const nice = (k, o) => parseKey(k).toLocaleDateString('en-GB', o || {weekday:'long', day:'numeric', month:'long'});
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const NUTS = ['kcal','protein','carbs','fat','fibre','sugar','satfat','salt'];
const NUT_LABEL = {kcal:'Calories', protein:'Protein', carbs:'Carbohydrates', fat:'Fat', fibre:'Fibre', sugar:'Sugar', satfat:'Saturated fat', salt:'Salt'};
/* the keys are fixed; the labels follow how the household talks: dinner at midday, tea in the evening */
const MEALS = [['breakfast','Breakfast'],['lunch','Dinner'],['dinner','Tea'],['snacks','Snacks']];
const WHO = ['jordan','laura'];
const CRIT = [['diary','Diary complete',20],['kcal','Calories in range',25],['protein','Protein target',25],['steps','Step target',15],['fibre','Fibre target',10],['water','Water target',5]];
/* UK reference intakes for an average adult, shown as a guide maximum */
const GUIDE_MAX = {sugar:90, satfat:20, salt:6};

/* Starting targets agreed for each person. Saved targets replace these. */
const DEFAULT_PEOPLE = {
  jordan:{name:'Jordan', kcal:2300, protein:160, carbs:253, fat:72, fibre:30, steps:10000, water:2500, startKg:96, targetKg:85},
  laura:{name:'Laura', kcal:1950, protein:130, carbs:211, fat:65, fibre:30, steps:10000, water:2000, startKg:63, targetKg:60}
};

/* Built-in foods, typical values: [name, amount, unit, serving label, kcal, protein, carbs, fat, fibre, sugar, sat fat, salt] */
const COMMON = [
  ['Chicken breast, cooked',100,'g','',165,31,0,3.6,0,0,1,0.2],
  ['Turkey mince 2% fat, raw',100,'g','',110,23,0,2,0,0,0.6,0.2],
  ['Beef mince 5% fat, raw',100,'g','',124,21.5,0,4.5,0,0,2,0.2],
  ['Salmon fillet, baked',100,'g','',208,22,0,13,0,0,2.5,0.1],
  ['Tuna in spring water, drained',100,'g','',113,25,0,1,0,0,0.3,0.8],
  ['Egg',1,'serving','1 medium egg',66,6.4,0,4.6,0,0,1.3,0.2],
  ['Greek yoghurt 0% fat',100,'g','',55,10,3.5,0.2,0,3.5,0.1,0.1],
  ['Cottage cheese',100,'g','',95,11,3.5,4,0,3.5,2.5,0.6],
  ['Cheddar cheese',100,'g','',416,25,0.1,35,0,0.1,22,1.8],
  ['Semi-skimmed milk',100,'ml','',50,3.6,4.8,1.8,0,4.8,1.1,0.1],
  ['Whey protein powder',1,'serving','1 scoop (30 g)',120,24,2,2,0,1.5,1,0.2],
  ['Porridge oats, dry',100,'g','',374,11,60,8,9,1,1.5,0],
  ['Wholemeal bread',1,'serving','1 medium slice (40 g)',93,4,16,1.1,2.8,1.4,0.2,0.4],
  ['White rice, cooked',100,'g','',130,2.7,28,0.3,0.4,0.1,0.1,0],
  ['Pasta, cooked',100,'g','',155,5.8,31,0.9,1.8,0.6,0.2,0],
  ['Potato, boiled',100,'g','',80,1.8,18,0.1,1.6,0.8,0,0],
  ['Sweet potato, baked',100,'g','',90,2,21,0.2,3.3,6.5,0.1,0.1],
  ['Baked beans',100,'g','',79,4.7,12.9,0.2,3.7,4.7,0,0.6],
  ['Lentils, cooked',100,'g','',116,9,20,0.4,8,1.8,0.1,0],
  ['Chickpeas, canned, drained',100,'g','',125,7,16,2.5,5,0.5,0.3,0],
  ['Broccoli, boiled',100,'g','',35,3.3,3.2,0.5,3,1.5,0.1,0],
  ['Mixed salad leaves',100,'g','',17,1.3,1.8,0.3,1.5,1.5,0,0],
  ['Tomatoes',100,'g','',18,0.9,3.1,0.2,1.2,3.1,0,0],
  ['Avocado',100,'g','',190,1.9,1.9,19.5,3.4,0.5,4.1,0],
  ['Banana',1,'serving','1 medium',107,1.3,27,0.4,3.1,14.5,0.1,0],
  ['Apple',1,'serving','1 medium',95,0.5,25,0.3,4.4,19,0,0],
  ['Orange juice',100,'ml','',45,0.6,10,0,0.1,9,0,0],
  ['Almonds',100,'g','',612,21,6.9,55.8,7.4,4.2,4.4,0],
  ['Peanut butter',100,'g','',600,25,13,50,6,5,8,0.5],
  ['Hummus',100,'g','',300,7,10,25,5,0.5,3,0.8],
  ['Olive oil',1,'serving','1 tablespoon',120,0,0,13.5,0,0,1.9,0],
  ['Butter',1,'serving','10 g',74,0.1,0.1,8.2,0,0.1,5.2,0.15],
  ['Dark chocolate 70%',100,'g','',590,8,34,42,11,29,25,0],
  ['Digestive biscuit',1,'serving','1 biscuit',71,1,9.4,3.2,0.5,2.5,1.5,0.2]
];

/* ---------- state ---------- */
const ui = {tab:'today', who:'jordan', date:today(), range:'3M', mealsTab:'plan', planWeek:weekStart(today())};
let sheet = null;
const data = {people:{}, foods:{}, recipes:{}, entries:{}, weights:{}, days:{}, plan:{}, shop:{}, cupboard:{}};
const COLS = Object.keys(data);
const sync = {mode:'connecting', loaded:false, note:'', email:''};
let sb = null, channel = null, lastLoad = 0, whoSet = false, authKey = '';
let EIDX = new Map();
