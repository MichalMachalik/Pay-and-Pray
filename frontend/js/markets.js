import { tr, numberLocale, language } from './preferences.js?v=ca3f5881bf735e53';
import { $, set, fmt, pct, safe, fmtShortPrague, fmtShortDate, link } from './common.js?v=deee652cffe9a766';
import { fetchJSON } from './api.js?v=1e7a39c00a88f5c0';

const MARKET_ASSETS=[
  ["WTI",2],["Brent",2],["Natural Gas",4],["Gasoline",4],
  ["EU Gas",2],["Gold",2],["EUR/USD",5],["EUR/CZK",4],["USD/CZK",4]
];

/* Compact monochrome pictograms for market instruments. */
const MARKET_ICONS={
  "WTI": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M32 5.5C25.9 17.4 11.1 29.3 11.1 40.3a20.9 20.9 0 0 0 41.8 0C52.9 29.3 38.1 17.4 32 5.5Z\" fill=\"#2383C0\"/><path d=\"M32 10c-2 10.5-14.7 21.7-14.7 30.2A16.7 16.7 0 0 0 33 57c-7-2.5-11.1-9-11.1-15.4C21.9 30.9 29.1 20.3 32 10Z\" fill=\"#54ACDD\"/><path d=\"M20.7 39.1c-.9 7.4 1.5 12.2 6.1 15\" stroke=\"#D1F5FF\" stroke-width=\"3.1\" stroke-linecap=\"round\" fill=\"none\"/><circle cx=\"49.2\" cy=\"14.8\" r=\"2.1\" fill=\"#8ED9F6\"/><path d=\"M48.8 6.6v3.3M47.2 8.25h3.3\" stroke=\"#8ED9F6\" stroke-width=\"1.7\" stroke-linecap=\"round\"/></svg>",
  "Brent": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"16\" y=\"11\" width=\"32\" height=\"44\" rx=\"7.3\" fill=\"#526EA1\"/><rect x=\"20.5\" y=\"14\" width=\"6\" height=\"38\" rx=\"2.1\" fill=\"#829DD1\"/><rect x=\"35\" y=\"14\" width=\"5.8\" height=\"38\" rx=\"2.1\" fill=\"#385883\"/><ellipse cx=\"32\" cy=\"12.5\" rx=\"16\" ry=\"5.9\" fill=\"#8DA6D3\"/><ellipse cx=\"32\" cy=\"12.1\" rx=\"12.2\" ry=\"3.7\" fill=\"#354F83\"/><path d=\"M16 25.8c6.2 3.3 25.9 3.3 32 0M16 40.2c6.2-3.3 25.9-3.3 32 0\" fill=\"none\" stroke=\"#D2E1FA\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><ellipse cx=\"32\" cy=\"54\" rx=\"16\" ry=\"5\" fill=\"#3D5B91\"/><path d=\"M19 53.5c5.9 3 20.1 3 26 0\" fill=\"none\" stroke=\"#B8CEF3\" stroke-width=\"2.2\" stroke-linecap=\"round\"/></svg>",
  "Natural Gas": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M36.3 5.1C38.2 20.9 27.8 24 25.6 32c-1.4-8-5.2-12.8-9-15.2-.2 10.4-7.9 18.2-7.9 27.4 0 14 10.2 21.5 23.3 21.5s23.3-7.5 23.3-21.5c0-12.2-10-26.7-19-39.1Z\" fill=\"#F46C47\" transform=\"tr(0 -6) scale(1 .98)\"/><path d=\"M33.7 21.1c1.3 9.8-9.6 15.1-9.6 23.1a9.6 9.6 0 1 0 19.2 0c0-7.2-5.1-16.7-9.6-23.1Z\" fill=\"#FFBA63\"/><path d=\"M34.6 38.9c.6 4.8-4.5 7.2-4.5 11.1a4.7 4.7 0 0 0 9.4 0c0-3.5-2.1-7.9-4.9-11.1Z\" fill=\"#FFF1AE\"/></svg>",
  "Gasoline": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"8\" y=\"10\" width=\"34\" height=\"43\" rx=\"6.1\" fill=\"#D94B65\"/><rect x=\"12\" y=\"14\" width=\"26\" height=\"18\" rx=\"2.7\" fill=\"#FFF1F2\"/><path d=\"M14 16.5h22v2H14Z\" fill=\"#FFD1D8\"/><path d=\"M12 45h25\" stroke=\"#FFE6EA\" stroke-width=\"3.5\" stroke-linecap=\"round\"/><circle cx=\"25\" cy=\"39\" r=\"2.9\" fill=\"#FFB9C6\"/><path d=\"M42.1 17.5l6.3 6.5v17.8a4.7 4.7 0 0 0 9.4 0V34l-5-5.6\" fill=\"none\" stroke=\"#AE3853\" stroke-width=\"4.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M43 19l-4-5\" stroke=\"#AE3853\" stroke-width=\"3\" stroke-linecap=\"round\"/></svg>",
  "EU Gas": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M34.5 7.4C38 22.3 25.3 27.5 25 35.3c-2.6-7.4-5.2-11.2-9.2-13C16 33 10.3 36.2 10.3 44.4a21.7 21.7 0 0 0 43.4 0c0-13-9.6-27.7-19.2-37Z\" fill=\"#3A97D0\"/><path d=\"M35.3 18.5c1.2 10.2-5.8 16.2-8.4 24-.9-4.1-2.6-6.5-4.6-8.7C23.3 46 19.9 48.1 29.2 56a15 15 0 0 0 13.7-14.8c0-6.5-2.4-13.4-7.6-22.7Z\" fill=\"#A4E0F8\"/><path d=\"M33.9 35.4c.4 6.1-6 8.9-6 13.5a6 6 0 0 0 12 0c0-4.3-2.6-9.8-6-13.5Z\" fill=\"#FFD369\"/><polygon points=\"11.00,11.60 11.55,13.24 13.28,13.26 11.89,14.29 12.41,15.94 11.00,14.94 9.59,15.94 10.11,14.29 8.72,13.26 10.45,13.24\" fill=\"#FFCC32\"/><polygon points=\"52.00,12.60 52.55,14.24 54.28,14.26 52.89,15.29 53.41,16.94 52.00,15.94 50.59,16.94 51.11,15.29 49.72,14.26 51.45,14.24\" fill=\"#FFCC32\"/><polygon points=\"50.00,25.20 50.41,26.43 51.71,26.44 50.67,27.22 51.06,28.46 50.00,27.70 48.94,28.46 49.33,27.22 48.29,26.44 49.59,26.43\" fill=\"#FFCC32\"/></svg>",
  "Gold": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M16 31h31.5l7.2 16.1-6.3 3.8H9.3L7 47.1 16 31Z\" fill=\"#D69B1B\"/><path d=\"M16 31h31.5l7.2 16.1H9Z\" fill=\"#F4BF41\"/><path d=\"M19.1 35h25.2l3.9 9.1H15Z\" fill=\"#FFDE7C\"/><path d=\"M19 8.5h26L51.4 28H12.6L19 8.5Z\" fill=\"#F8C953\"/><path d=\"M19 8.5h26l3.6 11H15.4Z\" fill=\"#FFE083\"/><path d=\"M20.2 12.4h22.2M18.7 24.1h26.6M14.9 46.1h34.2\" stroke=\"#FFF1AC\" stroke-width=\"3.1\" stroke-linecap=\"round\"/><path d=\"M9.5 52.2h39\" stroke=\"#B77A0C\" stroke-width=\"3.3\" stroke-linecap=\"round\"/><polygon points=\"51.00,8.80 51.73,10.99 54.04,11.01 52.19,12.39 52.88,14.59 51.00,13.25 49.12,14.59 49.81,12.39 47.96,11.01 50.27,10.99\" fill=\"#F0B626\"/></svg>",
  "EUR/USD": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"24\" cy=\"24\" r=\"18\" fill=\"#2459B4\"/><circle cx=\"24\" cy=\"24\" r=\"16\" fill=\"none\" stroke=\"#A7C7FA\" stroke-width=\"1.2\"/><text x=\"24\" y=\"33.2\" text-anchor=\"middle\" font-family=\"Arial,Helvetica,sans-serif\" font-size=\"29\" font-weight=\"700\" fill=\"#FFFFFF\">€</text><circle cx=\"43\" cy=\"42\" r=\"15.5\" fill=\"#FFFFFF\"/><circle cx=\"43\" cy=\"42\" r=\"14\" fill=\"#159978\"/><text x=\"43\" y=\"49\" text-anchor=\"middle\" font-family=\"Arial,Helvetica,sans-serif\" font-size=\"24\" font-weight=\"700\" fill=\"#FFFFFF\">$</text></svg>",
  "EUR/CZK": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"24\" cy=\"24\" r=\"18\" fill=\"#2459B4\"/><circle cx=\"24\" cy=\"24\" r=\"16\" fill=\"none\" stroke=\"#A7C7FA\" stroke-width=\"1.2\"/><text x=\"24\" y=\"33.2\" text-anchor=\"middle\" font-family=\"Arial,Helvetica,sans-serif\" font-size=\"29\" font-weight=\"700\" fill=\"#FFFFFF\">€</text><defs><clipPath id=\"paypray-eurczk-clip\"><circle cx=\"43\" cy=\"42\" r=\"14\"/></clipPath></defs><circle cx=\"43\" cy=\"42\" r=\"15.5\" fill=\"#FFFFFF\"/><g clip-path=\"url(#paypray-eurczk-clip)\"><rect x=\"28\" y=\"27\" width=\"30\" height=\"15\" fill=\"#FFFFFF\"/><rect x=\"28\" y=\"42\" width=\"30\" height=\"15\" fill=\"#DB4052\"/><path d=\"M28 27v30l17-15Z\" fill=\"#285A9F\"/></g><circle cx=\"43\" cy=\"42\" r=\"14\" fill=\"none\" stroke=\"#8B98AD\" stroke-width=\".9\"/></svg>",
  "USD/CZK": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"24\" cy=\"24\" r=\"18\" fill=\"#18866A\"/><circle cx=\"24\" cy=\"24\" r=\"16\" fill=\"none\" stroke=\"#91DECB\" stroke-width=\"1.2\"/><text x=\"24\" y=\"33.4\" text-anchor=\"middle\" font-family=\"Arial,Helvetica,sans-serif\" font-size=\"29\" font-weight=\"700\" fill=\"#FFFFFF\">$</text><defs><clipPath id=\"paypray-usdczk-clip\"><circle cx=\"43\" cy=\"42\" r=\"14\"/></clipPath></defs><circle cx=\"43\" cy=\"42\" r=\"15.5\" fill=\"#FFFFFF\"/><g clip-path=\"url(#paypray-usdczk-clip)\"><rect x=\"28\" y=\"27\" width=\"30\" height=\"15\" fill=\"#FFFFFF\"/><rect x=\"28\" y=\"42\" width=\"30\" height=\"15\" fill=\"#DB4052\"/><path d=\"M28 27v30l17-15Z\" fill=\"#285A9F\"/></g><circle cx=\"43\" cy=\"42\" r=\"14\" fill=\"none\" stroke=\"#8B98AD\" stroke-width=\".9\"/></svg>"
};


function economyLink(value,url){
  if(typeof url==='string'&&/^https:\/\//.test(url)){
    const a=document.createElement('a');a.href=url;a.rel='noopener noreferrer';a.target='_blank';a.textContent=value;return a;
  }
  return document.createTextNode(value);
}

/* Compact colorful flags for central-bank decisions and GDP snapshots. */
const ECONOMY_FLAGS={
  "USA": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"5\" y=\"17.79\" width=\"54\" height=\"28.42\" fill=\"#FFFFFF\"/><rect x=\"5\" y=\"17.790\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"22.162\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"26.535\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"30.907\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"35.279\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"39.652\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"44.024\" width=\"54\" height=\"2.191\" fill=\"#BE3041\"/><rect x=\"5\" y=\"17.79\" width=\"21.6\" height=\"15.303\" fill=\"#244A91\"/><polygon points=\"6.80,18.42 6.99,18.98 7.58,18.99 7.10,19.34 7.28,19.90 6.80,19.56 6.32,19.90 6.50,19.34 6.02,18.99 6.61,18.98\" fill=\"#FFFFFF\"/><polygon points=\"10.40,18.42 10.59,18.98 11.18,18.99 10.70,19.34 10.88,19.90 10.40,19.56 9.92,19.90 10.10,19.34 9.62,18.99 10.21,18.98\" fill=\"#FFFFFF\"/><polygon points=\"14.00,18.42 14.19,18.98 14.78,18.99 14.30,19.34 14.48,19.90 14.00,19.56 13.52,19.90 13.70,19.34 13.22,18.99 13.81,18.98\" fill=\"#FFFFFF\"/><polygon points=\"17.60,18.42 17.79,18.98 18.38,18.99 17.90,19.34 18.08,19.90 17.60,19.56 17.12,19.90 17.30,19.34 16.82,18.99 17.41,18.98\" fill=\"#FFFFFF\"/><polygon points=\"21.20,18.42 21.39,18.98 21.98,18.99 21.50,19.34 21.68,19.90 21.20,19.56 20.72,19.90 20.90,19.34 20.42,18.99 21.01,18.98\" fill=\"#FFFFFF\"/><polygon points=\"24.80,18.42 24.99,18.98 25.58,18.99 25.10,19.34 25.28,19.90 24.80,19.56 24.32,19.90 24.50,19.34 24.02,18.99 24.61,18.98\" fill=\"#FFFFFF\"/><polygon points=\"8.40,20.09 8.59,20.65 9.18,20.66 8.70,21.01 8.88,21.57 8.40,21.23 7.92,21.57 8.10,21.01 7.62,20.66 8.21,20.65\" fill=\"#FFFFFF\"/><polygon points=\"12.00,20.09 12.19,20.65 12.78,20.66 12.30,21.01 12.48,21.57 12.00,21.23 11.52,21.57 11.70,21.01 11.22,20.66 11.81,20.65\" fill=\"#FFFFFF\"/><polygon points=\"15.60,20.09 15.79,20.65 16.38,20.66 15.90,21.01 16.08,21.57 15.60,21.23 15.12,21.57 15.30,21.01 14.82,20.66 15.41,20.65\" fill=\"#FFFFFF\"/><polygon points=\"19.20,20.09 19.39,20.65 19.98,20.66 19.50,21.01 19.68,21.57 19.20,21.23 18.72,21.57 18.90,21.01 18.42,20.66 19.01,20.65\" fill=\"#FFFFFF\"/><polygon points=\"22.80,20.09 22.99,20.65 23.58,20.66 23.10,21.01 23.28,21.57 22.80,21.23 22.32,21.57 22.50,21.01 22.02,20.66 22.61,20.65\" fill=\"#FFFFFF\"/><polygon points=\"6.80,21.76 6.99,22.32 7.58,22.33 7.10,22.68 7.28,23.24 6.80,22.90 6.32,23.24 6.50,22.68 6.02,22.33 6.61,22.32\" fill=\"#FFFFFF\"/><polygon points=\"10.40,21.76 10.59,22.32 11.18,22.33 10.70,22.68 10.88,23.24 10.40,22.90 9.92,23.24 10.10,22.68 9.62,22.33 10.21,22.32\" fill=\"#FFFFFF\"/><polygon points=\"14.00,21.76 14.19,22.32 14.78,22.33 14.30,22.68 14.48,23.24 14.00,22.90 13.52,23.24 13.70,22.68 13.22,22.33 13.81,22.32\" fill=\"#FFFFFF\"/><polygon points=\"17.60,21.76 17.79,22.32 18.38,22.33 17.90,22.68 18.08,23.24 17.60,22.90 17.12,23.24 17.30,22.68 16.82,22.33 17.41,22.32\" fill=\"#FFFFFF\"/><polygon points=\"21.20,21.76 21.39,22.32 21.98,22.33 21.50,22.68 21.68,23.24 21.20,22.90 20.72,23.24 20.90,22.68 20.42,22.33 21.01,22.32\" fill=\"#FFFFFF\"/><polygon points=\"24.80,21.76 24.99,22.32 25.58,22.33 25.10,22.68 25.28,23.24 24.80,22.90 24.32,23.24 24.50,22.68 24.02,22.33 24.61,22.32\" fill=\"#FFFFFF\"/><polygon points=\"8.40,23.43 8.59,23.99 9.18,24.00 8.70,24.35 8.88,24.91 8.40,24.57 7.92,24.91 8.10,24.35 7.62,24.00 8.21,23.99\" fill=\"#FFFFFF\"/><polygon points=\"12.00,23.43 12.19,23.99 12.78,24.00 12.30,24.35 12.48,24.91 12.00,24.57 11.52,24.91 11.70,24.35 11.22,24.00 11.81,23.99\" fill=\"#FFFFFF\"/><polygon points=\"15.60,23.43 15.79,23.99 16.38,24.00 15.90,24.35 16.08,24.91 15.60,24.57 15.12,24.91 15.30,24.35 14.82,24.00 15.41,23.99\" fill=\"#FFFFFF\"/><polygon points=\"19.20,23.43 19.39,23.99 19.98,24.00 19.50,24.35 19.68,24.91 19.20,24.57 18.72,24.91 18.90,24.35 18.42,24.00 19.01,23.99\" fill=\"#FFFFFF\"/><polygon points=\"22.80,23.43 22.99,23.99 23.58,24.00 23.10,24.35 23.28,24.91 22.80,24.57 22.32,24.91 22.50,24.35 22.02,24.00 22.61,23.99\" fill=\"#FFFFFF\"/><polygon points=\"6.80,25.10 6.99,25.66 7.58,25.67 7.10,26.02 7.28,26.58 6.80,26.24 6.32,26.58 6.50,26.02 6.02,25.67 6.61,25.66\" fill=\"#FFFFFF\"/><polygon points=\"10.40,25.10 10.59,25.66 11.18,25.67 10.70,26.02 10.88,26.58 10.40,26.24 9.92,26.58 10.10,26.02 9.62,25.67 10.21,25.66\" fill=\"#FFFFFF\"/><polygon points=\"14.00,25.10 14.19,25.66 14.78,25.67 14.30,26.02 14.48,26.58 14.00,26.24 13.52,26.58 13.70,26.02 13.22,25.67 13.81,25.66\" fill=\"#FFFFFF\"/><polygon points=\"17.60,25.10 17.79,25.66 18.38,25.67 17.90,26.02 18.08,26.58 17.60,26.24 17.12,26.58 17.30,26.02 16.82,25.67 17.41,25.66\" fill=\"#FFFFFF\"/><polygon points=\"21.20,25.10 21.39,25.66 21.98,25.67 21.50,26.02 21.68,26.58 21.20,26.24 20.72,26.58 20.90,26.02 20.42,25.67 21.01,25.66\" fill=\"#FFFFFF\"/><polygon points=\"24.80,25.10 24.99,25.66 25.58,25.67 25.10,26.02 25.28,26.58 24.80,26.24 24.32,26.58 24.50,26.02 24.02,25.67 24.61,25.66\" fill=\"#FFFFFF\"/><polygon points=\"8.40,26.77 8.59,27.33 9.18,27.34 8.70,27.69 8.88,28.25 8.40,27.91 7.92,28.25 8.10,27.69 7.62,27.34 8.21,27.33\" fill=\"#FFFFFF\"/><polygon points=\"12.00,26.77 12.19,27.33 12.78,27.34 12.30,27.69 12.48,28.25 12.00,27.91 11.52,28.25 11.70,27.69 11.22,27.34 11.81,27.33\" fill=\"#FFFFFF\"/><polygon points=\"15.60,26.77 15.79,27.33 16.38,27.34 15.90,27.69 16.08,28.25 15.60,27.91 15.12,28.25 15.30,27.69 14.82,27.34 15.41,27.33\" fill=\"#FFFFFF\"/><polygon points=\"19.20,26.77 19.39,27.33 19.98,27.34 19.50,27.69 19.68,28.25 19.20,27.91 18.72,28.25 18.90,27.69 18.42,27.34 19.01,27.33\" fill=\"#FFFFFF\"/><polygon points=\"22.80,26.77 22.99,27.33 23.58,27.34 23.10,27.69 23.28,28.25 22.80,27.91 22.32,28.25 22.50,27.69 22.02,27.34 22.61,27.33\" fill=\"#FFFFFF\"/><polygon points=\"6.80,28.44 6.99,29.00 7.58,29.01 7.10,29.36 7.28,29.92 6.80,29.58 6.32,29.92 6.50,29.36 6.02,29.01 6.61,29.00\" fill=\"#FFFFFF\"/><polygon points=\"10.40,28.44 10.59,29.00 11.18,29.01 10.70,29.36 10.88,29.92 10.40,29.58 9.92,29.92 10.10,29.36 9.62,29.01 10.21,29.00\" fill=\"#FFFFFF\"/><polygon points=\"14.00,28.44 14.19,29.00 14.78,29.01 14.30,29.36 14.48,29.92 14.00,29.58 13.52,29.92 13.70,29.36 13.22,29.01 13.81,29.00\" fill=\"#FFFFFF\"/><polygon points=\"17.60,28.44 17.79,29.00 18.38,29.01 17.90,29.36 18.08,29.92 17.60,29.58 17.12,29.92 17.30,29.36 16.82,29.01 17.41,29.00\" fill=\"#FFFFFF\"/><polygon points=\"21.20,28.44 21.39,29.00 21.98,29.01 21.50,29.36 21.68,29.92 21.20,29.58 20.72,29.92 20.90,29.36 20.42,29.01 21.01,29.00\" fill=\"#FFFFFF\"/><polygon points=\"24.80,28.44 24.99,29.00 25.58,29.01 25.10,29.36 25.28,29.92 24.80,29.58 24.32,29.92 24.50,29.36 24.02,29.01 24.61,29.00\" fill=\"#FFFFFF\"/><polygon points=\"8.40,30.11 8.59,30.67 9.18,30.68 8.70,31.03 8.88,31.59 8.40,31.25 7.92,31.59 8.10,31.03 7.62,30.68 8.21,30.67\" fill=\"#FFFFFF\"/><polygon points=\"12.00,30.11 12.19,30.67 12.78,30.68 12.30,31.03 12.48,31.59 12.00,31.25 11.52,31.59 11.70,31.03 11.22,30.68 11.81,30.67\" fill=\"#FFFFFF\"/><polygon points=\"15.60,30.11 15.79,30.67 16.38,30.68 15.90,31.03 16.08,31.59 15.60,31.25 15.12,31.59 15.30,31.03 14.82,30.68 15.41,30.67\" fill=\"#FFFFFF\"/><polygon points=\"19.20,30.11 19.39,30.67 19.98,30.68 19.50,31.03 19.68,31.59 19.20,31.25 18.72,31.59 18.90,31.03 18.42,30.68 19.01,30.67\" fill=\"#FFFFFF\"/><polygon points=\"22.80,30.11 22.99,30.67 23.58,30.68 23.10,31.03 23.28,31.59 22.80,31.25 22.32,31.59 22.50,31.03 22.02,30.68 22.61,30.67\" fill=\"#FFFFFF\"/><polygon points=\"6.80,31.78 6.99,32.34 7.58,32.35 7.10,32.70 7.28,33.26 6.80,32.92 6.32,33.26 6.50,32.70 6.02,32.35 6.61,32.34\" fill=\"#FFFFFF\"/><polygon points=\"10.40,31.78 10.59,32.34 11.18,32.35 10.70,32.70 10.88,33.26 10.40,32.92 9.92,33.26 10.10,32.70 9.62,32.35 10.21,32.34\" fill=\"#FFFFFF\"/><polygon points=\"14.00,31.78 14.19,32.34 14.78,32.35 14.30,32.70 14.48,33.26 14.00,32.92 13.52,33.26 13.70,32.70 13.22,32.35 13.81,32.34\" fill=\"#FFFFFF\"/><polygon points=\"17.60,31.78 17.79,32.34 18.38,32.35 17.90,32.70 18.08,33.26 17.60,32.92 17.12,33.26 17.30,32.70 16.82,32.35 17.41,32.34\" fill=\"#FFFFFF\"/><polygon points=\"21.20,31.78 21.39,32.34 21.98,32.35 21.50,32.70 21.68,33.26 21.20,32.92 20.72,33.26 20.90,32.70 20.42,32.35 21.01,32.34\" fill=\"#FFFFFF\"/><polygon points=\"24.80,31.78 24.99,32.34 25.58,32.35 25.10,32.70 25.28,33.26 24.80,32.92 24.32,33.26 24.50,32.70 24.02,32.35 24.61,32.34\" fill=\"#FFFFFF\"/><rect x=\"5\" y=\"17.79\" width=\"54\" height=\"28.42\" rx=\"1.6\" fill=\"none\" stroke=\"#73819A\" stroke-opacity=\".35\" stroke-width=\".75\"/></svg>",
  "EU": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"6\" y=\"14.7\" width=\"52\" height=\"34.6\" rx=\"2.1\" fill=\"#1246AD\"/><polygon points=\"32.00,17.75 32.47,19.15 33.95,19.17 32.76,20.05 33.20,21.46 32.00,20.60 30.80,21.46 31.24,20.05 30.05,19.17 31.53,19.15\" fill=\"#FFCC32\"/><polygon points=\"38.10,19.38 38.57,20.79 40.05,20.80 38.86,21.68 39.30,23.09 38.10,22.23 36.90,23.09 37.34,21.68 36.15,20.80 37.63,20.79\" fill=\"#FFCC32\"/><polygon points=\"42.57,23.85 43.04,25.25 44.52,25.27 43.33,26.15 43.77,27.56 42.57,26.70 41.36,27.56 41.81,26.15 40.62,25.27 42.10,25.25\" fill=\"#FFCC32\"/><polygon points=\"44.20,29.95 44.67,31.35 46.15,31.37 44.96,32.25 45.40,33.66 44.20,32.80 43.00,33.66 43.44,32.25 42.25,31.37 43.73,31.35\" fill=\"#FFCC32\"/><polygon points=\"42.57,36.05 43.04,37.45 44.52,37.47 43.33,38.35 43.77,39.76 42.57,38.90 41.36,39.76 41.81,38.35 40.62,37.47 42.10,37.45\" fill=\"#FFCC32\"/><polygon points=\"38.10,40.52 38.57,41.92 40.05,41.93 38.86,42.81 39.30,44.22 38.10,43.37 36.90,44.22 37.34,42.81 36.15,41.93 37.63,41.92\" fill=\"#FFCC32\"/><polygon points=\"32.00,42.15 32.47,43.55 33.95,43.57 32.76,44.45 33.20,45.86 32.00,45.00 30.80,45.86 31.24,44.45 30.05,43.57 31.53,43.55\" fill=\"#FFCC32\"/><polygon points=\"25.90,40.52 26.37,41.92 27.85,41.93 26.66,42.81 27.10,44.22 25.90,43.37 24.70,44.22 25.14,42.81 23.95,41.93 25.43,41.92\" fill=\"#FFCC32\"/><polygon points=\"21.43,36.05 21.90,37.45 23.38,37.47 22.19,38.35 22.64,39.76 21.43,38.90 20.23,39.76 20.67,38.35 19.48,37.47 20.96,37.45\" fill=\"#FFCC32\"/><polygon points=\"19.80,29.95 20.27,31.35 21.75,31.37 20.56,32.25 21.00,33.66 19.80,32.80 18.60,33.66 19.04,32.25 17.85,31.37 19.33,31.35\" fill=\"#FFCC32\"/><polygon points=\"21.43,23.85 21.90,25.25 23.38,25.27 22.19,26.15 22.64,27.56 21.43,26.70 20.23,27.56 20.67,26.15 19.48,25.27 20.96,25.25\" fill=\"#FFCC32\"/><polygon points=\"25.90,19.38 26.37,20.79 27.85,20.80 26.66,21.68 27.10,23.09 25.90,22.23 24.70,23.09 25.14,21.68 23.95,20.80 25.43,20.79\" fill=\"#FFCC32\"/><rect x=\"6\" y=\"14.7\" width=\"52\" height=\"34.6\" rx=\"2.1\" fill=\"none\" stroke=\"#253963\" stroke-opacity=\".45\" stroke-width=\".75\"/></svg>",
  "ČR": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"6\" y=\"14.7\" width=\"52\" height=\"34.6\" rx=\"2.1\" fill=\"#FFFFFF\"/><path d=\"M6 32h52v17.3H6Z\" fill=\"#DA3649\"/><path d=\"M6 14.7V49.3L32 32Z\" fill=\"#24559A\"/><rect x=\"6\" y=\"14.7\" width=\"52\" height=\"34.6\" rx=\"2.1\" fill=\"none\" stroke=\"#73819A\" stroke-opacity=\".42\" stroke-width=\".8\"/></svg>"
};
function showEconomyRows(id,items,kind){
  const target=$(id);if(!target)return;
  const frag=document.createDocumentFragment();
  for(const x of items.slice(0,3)){
    const tableRow=document.createElement('tr');
    const name=document.createElement('td');
    const label=document.createElement('span');label.className='economy-symbol';
    const flagCode=({FED:'USA',ECB:'EU','ČNB':'ČR'})[x.id]||x.id;
    if(ECONOMY_FLAGS[flagCode]){
      const flag=document.createElement('span');flag.className='economy-flag';
      flag.setAttribute('aria-hidden','true');
      flag.innerHTML=ECONOMY_FLAGS[flagCode];label.append(flag);
    }
    label.append(economyLink(language()==='en'?(({ 'ČNB':'CNB','ČR':'CZ' })[x.id]||String(x.id||'—')):String(x.id||'—'),x.url));name.append(label);
    const price=document.createElement('td');price.className='economy-main';
    const period=document.createElement('td');
    if(kind==='rates'){
      if(Number.isFinite(x.lowerPercent)&&Number.isFinite(x.upperPercent)){
        price.textContent=fmt(x.lowerPercent)+'–'+fmt(x.upperPercent)+' %';
      }else price.textContent=Number.isFinite(x.valuePercent)?fmt(x.valuePercent)+' %':'—';
      period.textContent=fmtShortDate(x.effectiveDate);
      tableRow.append(name,price,period);
    }else{
      if(Number.isFinite(x.valuePercent)){
        price.textContent=fmt(Math.abs(x.valuePercent))+' %';
        if(x.valuePercent!==0)price.classList.add(x.valuePercent>0?'economy-positive':'economy-negative');
      }else price.textContent='—';
      period.textContent=String(x.period||'').replace(/^(\d{4})-Q(\d)$/,'Q$2 $1');
      const pub=document.createElement('td');pub.className='economy-caption';pub.textContent=fmtShortDate(x.releaseDate);
      tableRow.append(name,price,period,pub);
    }
    frag.append(tableRow);
  }
  if(!frag.childNodes.length){
    const tableRow=document.createElement('tr'),td=document.createElement('td');
    td.colSpan=kind==='rates'?3:4;td.textContent=tr('Data nedostupná');tableRow.append(td);frag.append(tableRow);
  }
  target.replaceChildren(frag);
}
async function loadEconomy(replay=false){
  try{
    const d=await fetchJSON('data/economy.json',replay);
    if(!Array.isArray(d.rates)||!Array.isArray(d.gdp))throw Error('Incomplete economy data');
    showEconomyRows('policy-rates',d.rates,'rates');
    showEconomyRows('quarterly-gdp',d.gdp,'gdp');
  }catch(err){
    showEconomyRows('policy-rates',[],'rates');
    showEconomyRows('quarterly-gdp',[],'gdp');
  }
}

function renderMarketRows(rootId,ids,quotes){
  const tbody=$(rootId);if(!tbody)return;
  const frag=document.createDocumentFragment();
  const byId=new Map(quotes.map(q=>[q.id,q]));
  for(const ident of ids){
    const decimals=MARKET_ASSETS.find(x=>x[0]===ident)?.[1]??2;
    const q=byId.get(ident);
    const tableRow=document.createElement('tr');
    const first=document.createElement('td');
    const symbol=document.createElement('span');symbol.className='market-symbol';
    const pictogram=document.createElement('span');pictogram.className='market-icon';
    pictogram.setAttribute('aria-hidden','true');
    pictogram.innerHTML=MARKET_ICONS[ident]||'';
    symbol.append(pictogram);
    if(q&&typeof q.sourceUrl==='string'&&/^https:\/\/tradingeconomics\.com\//.test(q.sourceUrl)){
      const a=document.createElement('a');a.href=q.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent=ident;symbol.append(a);
    } else symbol.append(document.createTextNode(ident));
    first.append(symbol);
    const value=document.createElement('td');
    const movement=document.createElement('td');
    if(q&&Number.isFinite(q.price)&&q.price>0&&Number.isFinite(q.changePercent)&&/^\d{4}-\d{2}-\d{2}$/.test(q.quoteDateISO||'')){
      value.textContent=q.price.toLocaleString(numberLocale(),{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
      const unit=document.createElement('span');unit.className='market-unit';unit.textContent=q.unit||'';
      value.append(unit);
      movement.textContent=Math.abs(q.changePercent).toLocaleString(numberLocale(),{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
      movement.className=q.changePercent>0?'market-up':q.changePercent<0?'market-down':'';
      tableRow.title=tr('Trading Economics · datum kotace ')+q.quoteDateISO;
    }else{
      value.textContent='—';movement.textContent='—';
    }
    tableRow.append(first,value,movement);frag.append(tableRow);
  }
  tbody.replaceChildren(frag);
}
async function loadMarkets(replay=false){
  try{
    const data=await fetchJSON('data/markets.json',replay);
    if(!Array.isArray(data.quotes))throw Error('Invalid quote data');
    renderMarketRows('commodity-rows',MARKET_ASSETS.slice(0,6).map(x=>x[0]),data.quotes);
    renderMarketRows('fx-rows',['EUR/USD','EUR/CZK','USD/CZK'],data.quotes);
    // The footer describes the oldest row, not the most recent partial refresh.
    const marketFreshness=ids=>{
      const rows=ids.map(id=>data.quotes.find(q=>q.id===id));
      const dates=rows.map(q=>Date.parse(q?.fetchedAtUtc||''));
      if(dates.some(t=>!Number.isFinite(t)))return tr('Čas načtení neověřen');
      const oldest=Math.min(...dates),stale=dates.filter(t=>Date.now()-t>65*60000).length;
      return tr('Načteno ')+fmtShortPrague(new Date(oldest).toISOString())+(stale?' · '+stale+'/'+ids.length+tr(' starších údajů'):'');
    };
    set('commodities-updated',marketFreshness(MARKET_ASSETS.slice(0,6).map(x=>x[0])));
    set('fx-updated',marketFreshness(['EUR/USD','EUR/CZK','USD/CZK']));
  }catch(err){
    renderMarketRows('commodity-rows',MARKET_ASSETS.slice(0,6).map(x=>x[0]),[]);
    renderMarketRows('fx-rows',['EUR/USD','EUR/CZK','USD/CZK'],[]);
    set('commodities-updated',tr('Data nedostupná'));set('fx-updated',tr('Data nedostupná'));
  }
}

async function loadTop10(replay=false) {
  const body=$('top10-body');
  if(!body) return;
  try {
    const data=await fetchJSON('data/top10.json',replay);
    if(!Array.isArray(data.companies)||data.companies.length<10) throw new Error('incomplete data');
    const items=data.companies.slice().sort((a,b)=>b.marketCapUsd-a.marketCapUsd).slice(0,10);
    const frag=document.createDocumentFragment();
    for(const [i,c] of items.entries()) {
      if(!/^[A-Z]{1,6}$/.test(c.ticker)||!Number.isFinite(c.marketCapUsd)||!Number.isFinite(c.priceUsd)) throw new Error('invalid company data');
      const tableRow=document.createElement('tr');
      const tdRank=document.createElement('td');tdRank.textContent=String(i+1);
      const tdName=document.createElement('td');
      const wrap=document.createElement('div');wrap.className='top10-name';
      const img=document.createElement('img');img.className='top10-logo';img.loading='lazy';img.alt='';
      img.src='https://companiesmarketcap.com/img/company-logos/64/'+encodeURIComponent(c.ticker)+'.png';
      const fallback=document.createElement('span');fallback.className='top10-fallback';fallback.textContent=c.ticker.slice(0,2);
      img.onerror=()=>{img.style.display='none';fallback.style.display='inline-flex';};
      const labels=document.createElement('div');
      const name=document.createElement('div');name.className='top10-company';name.textContent=c.name||c.ticker;
      const symbol=document.createElement('div');symbol.className='top10-ticker';symbol.textContent=c.ticker;
      labels.append(name,symbol);wrap.append(img,fallback,labels);tdName.append(wrap);
      const cap=document.createElement('td');
      const capUsd=c.marketCapUsd;
      cap.textContent=capUsd>=1e12?'$'+(capUsd/1e12).toFixed(3)+' T':'$'+(capUsd/1e9).toFixed(2)+' B';
      const price=document.createElement('td');
      price.textContent='$'+c.priceUsd.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
      const day=document.createElement('td');
      if(Number.isFinite(c.changePercent)) {
        day.textContent=Math.abs(c.changePercent).toLocaleString(numberLocale(),{minimumFractionDigits:2,maximumFractionDigits:2})+' %';
        day.className=c.changePercent>0?'up':c.changePercent<0?'down':'';
      } else {day.textContent='—';}
      tableRow.append(tdRank,tdName,cap,price,day);frag.append(tableRow);
    }
    body.replaceChildren(frag);
    const src=$('top10-source');
    if(src){
      src.removeAttribute('data-i18n');
      const official=data.source==='Nasdaq';
      src.textContent=official?'Nasdaq':'CompaniesMarketCap';
      src.href=official?'https://api.nasdaq.com/api/quote/list-type/nasdaq100':'https://companiesmarketcap.com/';
      if(official&&/^\d{4}-\d{2}-\d{2}$/.test(data.rankingSourceDate||''))src.textContent+=' · '+data.rankingSourceDate;
    }
    const checked=Date.parse(data.fetchedAtUtc||'');
    set('top10-time',data.fetchedAtPrague?tr('Načteno ')+data.fetchedAtPrague+tr(' Praha')+(Number.isFinite(checked)&&Date.now()-checked>65*60000?tr(' · starší údaje'):''):tr('Poslední ověřená data'));
  } catch(err) {
    if(body.textContent.includes(tr('Načítání'))) {
      const tableRow=document.createElement('tr');
      const td=document.createElement('td');td.colSpan=5;td.textContent=tr('Data nejsou dostupná');
      tableRow.append(td);body.replaceChildren(tableRow);
    }
  }
}

async function loadFutures(replay=false){
  try{
    const q=await fetchJSON('data/futures.json',replay);
    if(q.symbol!=='NQ=F'||q.instrumentType!=='FUTURES')throw new Error('invalid futures instrument');
    const time=Date.parse(q.quotedAtUtc||'');
    if(!Number.isFinite(time)||!Number.isFinite(q.price)||q.price<=1000)throw new Error('invalid futures quote');
    const age=Date.now()-time;
    if(age < -120000)throw new Error('future futures quote');
    set('futures-price',fmt(q.price));
    set('futures-change',typeof q.changePercent==='number'?pct(q.changePercent):'—');
    $('futures-change').className='value '+(q.changePercent<0?'red':q.changePercent>0?'green':'neutral');
    const freshness=age>65*60000?'stale':'delayed';
    $('futures-price').setAttribute('data-freshness',freshness);
    const lag=age>86400000?tr(' · poslední dostupná kotace, starší než 24 h'):
      age>1800000?tr(' · starší údaj'):tr(' · zpožděná data');
    const checked=fmtShortPrague(q.checkedAtUtc||q.fetchedAtUtc);
    const quoted=q.quotedAtPrague||fmtShortPrague(q.quotedAtUtc)||tr('čas neuveden');
    set('futures-time',tr('Kotace ')+String(quoted)+tr(' Praha')+lag+
      (checked?tr(' · Kontrola ')+checked:''));
    // Reference belongs to the NQ futures series, never to the cash NDX ATH.
    const peakEl=$('futures-ath');
    if(peakEl){
      try{
        const peak=await fetchJSON('data/futures-ath.json',replay);
        if(peak.symbol!=='NQ=F'||!Number.isFinite(peak.maxPrice)||peak.maxPrice<=1000||
          !['52w','historical'].includes(peak.benchmark))throw new Error('Invalid NQ high');
        const maxPrice=Math.max(q.price,peak.maxPrice);
        const below=Math.max(0,(maxPrice-q.price)/maxPrice*100);
        const historical=peak.benchmark==='historical';
        const label=historical?tr('Od historického maxima'):tr('Od maxima za 52 týdnů');
        peakEl.textContent=label+': '+fmt(below)+' % (maximum: '+fmt(maxPrice)+tr(' bodů)');
        peakEl.className='futures-ath'+(below<0.005?' is-at-peak':'');
        peakEl.title='E-mini Nasdaq-100 futures · '+(historical?tr('historické maximum souvislé řady NQ=F'):tr('maximální high posledních 52 týdnů'))+' · '+String(peak.source||tr('Zdroj neuveden'));
      }catch(highError){
        peakEl.className='futures-ath is-unavailable';
        peakEl.textContent=tr('Maximum futures NQ není ověřeno');
        peakEl.removeAttribute('title');
      }
    }
  }catch(err){
    set('futures-price','—');
    set('futures-change','—');
    $('futures-price').setAttribute('data-freshness','unavailable');
    set('futures-time',tr('Aktuální futures kotace není ověřena'));
    set('futures-ath','');
  }
}

export { loadEconomy, loadMarkets, loadTop10, loadFutures };
