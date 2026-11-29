import {readFileSync} from 'node:fs';
import {join} from 'node:path';

export function migrateStaffDetails(db,root){
 if(db.prepare('SELECT 1 FROM schema_migrations WHERE version=8').get())return;
 db.exec('BEGIN IMMEDIATE');
 try{
  db.exec(readFileSync(join(root,'migrations','008_staff_details.sql'),'utf8'));
  db.prepare('INSERT INTO schema_migrations(version) VALUES(8)').run();
  db.exec('COMMIT');
 }catch(error){db.exec('ROLLBACK');throw error;}
}
