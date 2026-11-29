import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function migrateBillDetails(db,root) {
 if(db.prepare('SELECT 1 FROM schema_migrations WHERE version=7').get())return;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec(readFileSync(join(root,'migrations','007_paid_bill_details.sql'),'utf8'));
  db.prepare('INSERT INTO schema_migrations(version) VALUES(7)').run();
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
