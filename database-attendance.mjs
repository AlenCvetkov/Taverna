import {readFileSync} from 'node:fs';
import {join} from 'node:path';
export function migrateAttendance(db,root){
 if(db.prepare('SELECT 1 FROM schema_migrations WHERE version=11').get())return;
 db.exec('BEGIN IMMEDIATE');
 try{db.exec(readFileSync(join(root,'migrations','011_attendance.sql'),'utf8'));db.prepare('INSERT INTO schema_migrations(version) VALUES(11)').run();db.exec('COMMIT');}
 catch(error){db.exec('ROLLBACK');throw error;}
}
