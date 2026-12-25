// 运行时路径：技能目录只放代码，数据/登录态/凭证全部落在运行时目录
//   默认 data/jygs/{cache,output}；可用 JYGS_DATA_DIR 覆盖
//   凭证文件 account.json 也在运行时目录，绝不放进技能目录
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = process.env.JYGS_DATA_DIR
  ? path.resolve(process.env.JYGS_DATA_DIR)
  : path.resolve(__dirname, '../../../../../data/jygs');

const CACHE_DIR = path.join(ROOT, 'cache');
const OUTPUT_DIR = path.join(ROOT, 'output');
const ACCOUNT_FILE = path.join(ROOT, 'account.json');
const CALENDAR_FILE = path.join(CACHE_DIR, 'calendar.json');
const OWN_STATE = path.join(CACHE_DIR, 'jygs_state.json');
const LOGIN_PROFILE = path.join(CACHE_DIR, '.login-profile');

const STATE = process.env.JYGS_STATE ? path.resolve(process.env.JYGS_STATE) : OWN_STATE;

function ensureDirs() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

function prepareState() { return STATE; }

module.exports = {
  ROOT, CACHE_DIR, OUTPUT_DIR, ACCOUNT_FILE, CALENDAR_FILE,
  OWN_STATE, STATE, LOGIN_PROFILE,
  ensureDirs, prepareState,
};
