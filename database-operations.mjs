import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function migrateOperations(db,root){
 if(db.prepare('SELECT 1 FROM schema_migrations WHERE version=12').get())return;
 db.exec('BEGIN IMMEDIATE');
 try{db.exec(readFileSync(join(root,'migrations','012_voids_and_shifts.sql'),'utf8'));db.prepare('INSERT INTO schema_migrations(version) VALUES(12)').run();db.exec('COMMIT');}
 catch(error){db.exec('ROLLBACK');throw error;}
}
