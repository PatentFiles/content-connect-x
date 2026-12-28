/** Checked source additions are separate from the dated production snapshot.
 * Hash and DDL checks prevent a stale or invented overlay passing unnoticed.
 * Actual migration execution is additionally tested by isolated-migration-replay.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const identifier=value=>typeof value==='string'&&/^[a-z_][a-z0-9_]*$/.test(value);
export function applySourceAdditions(available,contract,read=filename=>fs.readFileSync(path.resolve(filename),'utf8')){
 if(contract?.schema!=='public'||contract.production_verified!==false||!Array.isArray(contract.migrations))throw Error('Invalid source-only schema contract');
 const applied=[];
 for(const migration of contract.migrations){
  if(!/^supabase\/migrations\/[0-9]+_[a-z0-9_]+\.sql$/.test(migration.path))throw Error('Unsafe migration path');
  const original=read(migration.path).replace(/\r\n/g,'\n');
  if(createHash('sha256').update(original).digest('hex')!==migration.sha256)throw Error('Migration changed; review its schema contract: '+migration.path);
  const sql=original.replace(/--[^\n]*/g,'');
  for(const [table,columns] of Object.entries(migration.tables||{})){
   if(!identifier(table)||!Array.isArray(columns)||!columns.length||!columns.every(identifier))throw Error('Invalid table definition');
   const declaration=new RegExp('^\\s*create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.'+table+'\\s*\\(([\\s\\S]*?)^\\s*\\);','im').exec(sql);
   if(!declaration)throw Error('Source table DDL not found: '+table);
   for(const column of columns)if(!new RegExp('^\\s*'+column+'\\s+','m').test(declaration[1]))throw Error('Source column DDL not found: '+table+'.'+column);
   const fields=available.get(table)||new Set();for(const column of columns)fields.add(column);available.set(table,fields);
  }
  for(const [table,columns] of Object.entries(migration.columns||{})){
   if(!identifier(table)||!Array.isArray(columns)||!columns.length||!columns.every(identifier)||!available.has(table))throw Error('Invalid additive column contract');
   for(const column of columns){
    if(!new RegExp('^\\s*alter\\s+table\\s+public\\.'+table+'\\s+add\\s+column\\s+(?:if\\s+not\\s+exists\\s+)?'+column+'\\s+','im').test(sql))throw Error('Additive column DDL not found: '+table+'.'+column);
    available.get(table).add(column);
   }
  }
  applied.push({path:migration.path,sha256:migration.sha256,production_verified:false});
 }
 return applied;
}
