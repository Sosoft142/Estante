import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Usa somente registros fictícios e serviços simulados, sem Gist.
export async function testImport(browser,origin){
  for(const width of [360,1440]){
    const context=await browser.newContext({viewport:{width,height:810},serviceWorkers:'block'});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(url.startsWith(origin+'/'))return route.continue();
      if(url==='https://brasilapi.com.br/api/isbn/v1/9780306406157')
        return route.fulfill({json:{isbn:'9780306406157',title:'Novo livro',authors:['Ana'],year:2019,page_count:303,publisher:'Livros'}});
      return route.abort();
    });
    await page.goto(origin);
    const key='minha-estante:v2', read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).books,key);
    await page.evaluate(k=>localStorage.setItem(k,JSON.stringify({v:3,updatedAt:'2024-01-01T00:00:00Z',books:[
      {id:'b-'+Date.UTC(2023,5,1,15,10,59).toString(36)+'-123ab',title:'Meu livro',author:'José',notes:'Manter',pages:100,pagesRead:62,status:'lendo'}
    ]})),key);
    await page.reload();
    const csv={name:'exemplo.csv',mimeType:'text/csv',buffer:Buffer.from(
      '\uFEFFTítulo;Autoria;ISBN-13;Páginas;Editora ou selo;Edição;Ano da edição;Observações\r\n'+
      'Meu Livro;Jose;;100;;;;\r\n'+
      '"Um; livro";Ana;9788545702870;123;Editorial;2;2023;"linha 1\nlinha ""2"""\r\n'+
      'Cópia;Outro;9788545702870;123;;;;\r\n'+
      'Inválido;;9788545702879;;;;;\r\n')};
    await page.click('#cfgbtn');
    const chooser=page.waitForEvent('filechooser');
    await page.click('#cfgCSV');
    await (await chooser).setFiles(csv);
    await page.waitForSelector('.csv-row');
    assert.equal(await page.locator('.csv-row input:checked').count(),1);
    assert.equal(await page.locator('.csv-row input:disabled').count(),2);
    await page.click('#applyCSV');
    const saved=await read();
    assert.equal(saved.length,2);
    assert.equal(saved[0].addedAt,'2023-06-01T15:10:59.000Z');
    assert.equal(saved[0].notes,'Manter');
    assert.equal(saved[0].pagesRead,62);
    assert.equal(saved[1].title,'Um; livro');
    assert.equal(saved[1].notes,'linha 1\nlinha "2"');
    assert.equal(saved[1].edition,'Editorial, 2ª ed., 2023');
    assert.equal(saved[1].year,null);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('minha-estante:recuperacao')).d.length),1);
    await page.setInputFiles('#csvfile',csv);
    await page.waitForSelector('.csv-row');
    assert.equal(await page.locator('.csv-row input:checked').count(),0);
    await page.click('#overlay [data-cancel]');
    await page.click('#add');
    await page.fill('#m_isbn','0-306-40615-2');
    await page.click('#lookupISBN');
    await page.waitForFunction(()=>document.querySelector('#m_title').value==='Novo livro');
    assert.equal(await page.inputValue('#m_author'),'Ana');
    assert.equal(await page.inputValue('#m_pages'),'303');
    await page.click('#overlay [data-save]');
    const sort=width>900?'#sortAdded':'[data-k=addedAt]';
    await page.click(sort);
    await page.reload();
    assert.equal(await page.locator('.title-txt').first().textContent(),'Novo livro');
    await page.click(sort);
    assert.equal(await page.locator('.title-txt').first().textContent(),'Meu livro');
    assert.equal((await read())[2].isbn,'9780306406157');
    // Série completa, inclusive horas e identificadores antigos.
    const prior=await read();
    await page.click('#cfgbtn');
    const download=page.waitForEvent('download');
    await page.click('#cfgExp');
    const file=await download;
    assert.match(file.suggestedFilename(),/\.csv$/);
    const backup=await file.path();
    const text=await readFile(backup,'utf8');
    assert.match(text,/Data e hora de adição/);
    assert.match(text,/T\d{2}:\d{2}:\d{2}\.\d{3}[+-]\d{2}:\d{2}/);
    await page.evaluate(k=>localStorage.removeItem(k),key);
    await page.reload();
    await page.setInputFiles('#csvfile',backup);
    await page.waitForSelector('.csv-row input:checked');
    await page.click('#applyCSV');
    assert.deepEqual(await read(),prior);
    await page.evaluate(k=>localStorage.removeItem(k),key);
    await page.reload();
    page.once('dialog',d=>d.accept());
    await page.setInputFiles('#impfile',backup);
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.books.length===3,key);
    assert.deepEqual(await read(),prior);
    await page.setInputFiles('#csvfile',{name:'codigos.csv',mimeType:'text/csv',buffer:Buffer.from('ISBN\n9780306406157\n')});
    await page.waitForSelector('.csv-row');
    assert.equal(await page.locator('#applyCSV').isDisabled(),true);
    await page.click('#overlay [data-cancel]');
    await page.evaluate(k=>localStorage.removeItem(k),key);
    await page.reload();
    await page.setInputFiles('#csvfile',{name:'codigos.csv',mimeType:'text/csv',buffer:Buffer.from('ISBN\n0306406152\n')});
    await page.click('#findCSV');
    await page.click('#applyCSV');
    assert.equal((await read())[0].title,'Novo livro');
    assert.deepEqual(errors,[]);
    await context.close();
    console.log('PASS: CSV, ISBN e data de adição em '+width+'px');
  }
}
