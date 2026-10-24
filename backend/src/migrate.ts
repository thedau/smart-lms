import {db} from './db';
async function main(){await db.initialize();try{await db.runMigrations();console.log('Database migrations complete');}finally{await db.destroy();}}
main().catch(error=>{console.error(error);process.exitCode=1;});
