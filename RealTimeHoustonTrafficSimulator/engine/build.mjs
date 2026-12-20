import {execFileSync as run} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
process.chdir(new URL('.',import.meta.url).pathname.replace(/^\/([A-Z]:)/i,'$1'));
const target='wasm32-unknown-unknown';
run('rustc',['core.rs','--edition=2021','--crate-type=cdylib','--target',target,'-O','-Cpanic=abort','-Cstrip=symbols','-Clto','-Clink-arg=--max-memory=67108864',...(process.env.RUST_LINKER?['-Clinker='+process.env.RUST_LINKER]:[]),'-o','core.wasm'],{stdio:'inherit'});
run(process.env.CXX||'clang++',['rain.cpp','--target=wasm32','-nostdlib','-O3','-ffp-contract=off','-Wl,--no-entry,--export=step,--export=drops,--export=output,--export=impacts,--strip-all','-o','rain.wasm'],{stdio:'inherit'});
for(const id of ['core','rain']){
 const b=readFileSync(id+'.wasm');
 if(!WebAssembly.validate(b))throw Error(id);
 writeFileSync('../src/engine/'+id+'-bytes.js',"export default '"+b.toString('base64')+"';\n");
}
