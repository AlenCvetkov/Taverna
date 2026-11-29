import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function migratePriceHistory(db,root){
 if(db.prepare('SELECT 1 FROM schema_migrations WHERE version=10').get())return;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec(readFileSync(join(root,'migrations','010_price_history.sql'),'utf8'));
  db.prepare('INSERT INTO schema_migrations(version) VALUES(10)').run();
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
