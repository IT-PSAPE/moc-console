// Actual shared component gate: see test/fixtures/property-controls/README.md.
async (page) => {
 const origin = new URL(page.url()).origin;
 await page.goto(`${origin}/test/fixtures/property-controls/index.html`);
 await page.getByRole('heading',{name:'Shared property controls',exact:true}).waitFor();
 const results=[];
 for (const theme of ['light','dark']) {
  for (const width of [1440,1024,768,481,390,320]) {
   await page.setViewportSize({width,height:844});
   await page.evaluate(theme=>{ document.documentElement.classList.toggle('dark',theme==='dark');document.documentElement.setAttribute('data-theme',theme); },theme);
   await page.evaluate(()=>document.fonts.ready);
   const data=await page.evaluate(()=>{
    const values=[...document.querySelectorAll('[data-ui-property-value]')];
    function box(el) { const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; }
    function textBox(el) { const node=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(!node)return box(el);const range=document.createRange();range.selectNodeContents(node);return box(range); }
    const rows = values.map((value, i) => {
     const control = value.querySelector('[data-ui-property-control]');
     const content = value.querySelector('[data-ui-property-control] :is(input,button>span,a>span), button>span') ?? value.firstElementChild ?? value;
     const caption = value.previousElementSibling;
     return { i, label: caption.textContent.trim(), value: box(value), caption: box(caption), content: box(content), text: textBox(content), control: control ? box(control) : null, choice: control?.dataset.uiPropertyControl === 'choice' };
    });
    return { viewport: innerWidth, doc: document.documentElement.scrollWidth, font: getComputedStyle(document.body).fontFamily, rows, outside: box(document.querySelector('[aria-label="Ghost outside property"]')) };
   });
   const edge=data.rows[0].value.x;
   const minHeight = width < 768 ? 44 : 32;
   for (const row of data.rows.filter(row=>row.control)) if(row.control.height < minHeight) throw new Error(`hit rect ${theme}/${width} row${row.i}: ${row.control.height}`);
   for (const row of data.rows) { if (Math.abs(row.content.x-edge)>1 && ![6,7].includes(row.i)) throw new Error(`axis ${theme}/${width} row${row.i}: ${row.content.x} vs ${edge}`); }
   for (const row of data.rows.filter(row => row.choice)) {
    const availableWidth = width < 768 ? row.value.width : Math.min(row.value.width, 256);
    const rightEdge = row.value.x + availableWidth;
    if (Math.abs(row.control.x + row.control.width - rightEdge) > 1) throw new Error(`Property choice width ${theme}/${width} ${row.label}: ${JSON.stringify(row)}`);
   }
   const linkedRecord = data.rows.find(row => row.label === 'Linked record');
   const linkedBottom = linkedRecord.text.y + linkedRecord.text.height;
   if (linkedRecord.text.y < linkedRecord.control.y - 1 || linkedBottom > linkedRecord.control.y + linkedRecord.control.height + 1) throw new Error(`Linked record text exceeds its control ${theme}/${width}: ${JSON.stringify(linkedRecord)}`);
   if(data.doc>width) throw new Error(`overflow ${theme}/${width}: ${data.doc}`);
   await page.screenshot({path:`output/playwright/property-controls/${theme}-${width}.png`,fullPage:true});
   results.push({theme,width,...data}); await page.evaluate(value => localStorage.setItem('property-control-matrix', JSON.stringify(value)), results);
  }
 }

 const propertyInput=page.getByRole('textbox',{name:'Property input',exact:true});
 await propertyInput.click({position:{x:2,y:2}});
 const focus=await propertyInput.evaluate(element=>{const shell=element.parentElement;const style=getComputedStyle(shell);return {active:element===document.activeElement,inputHeight:element.getBoundingClientRect().height,shellHeight:shell.getBoundingClientRect().height,border:style.borderTopColor,background:style.backgroundColor};});
 if(!focus.active||focus.inputHeight<focus.shellHeight-2)throw new Error(`input hit/focus ${JSON.stringify(focus)}`);
 await page.screenshot({path:'output/playwright/property-controls/phone-input-focus.png'});
 await page.locator('label').filter({hasText:/^Name/}).click();
 const association=await page.evaluate(()=>({active:document.activeElement?.getAttribute('aria-label'),labels:document.querySelector('[aria-label="Checklist name"]')?.labels.length}));
 if(association.active!=='Checklist name'||association.labels!==1)throw new Error(JSON.stringify(association));
 const category=page.getByRole('combobox',{name:'Equipment category',exact:true});
 await category.focus();await category.press('Enter');
 await page.waitForTimeout(600);
 const sheet=await page.evaluate(()=>{const list=document.querySelector('[role="listbox"]');const r=list?.getBoundingClientRect();const active=document.activeElement;return {label:document.querySelector('[role="dialog"]')?.getAttribute('aria-label'),list:r?{top:r.top,bottom:r.bottom,height:r.height}:null,scrollHeight:list?.scrollHeight,scrollTop:list?.scrollTop,active:active?.textContent,role:active?.getAttribute('role'),selected:active?.getAttribute('aria-selected'),viewport:innerHeight};});
 if(!sheet.list||sheet.list.bottom>844||sheet.role!=='option'||sheet.selected!=='true')throw new Error(`sheet ${JSON.stringify(sheet)}`);
 await page.getByRole('option',{name:'Timezone 15',exact:true}).click();
 await page.getByRole('button',{name:'Next month',exact:true}).click();
 await page.getByRole('heading',{name:'January 2027',exact:true}).waitFor();
 await page.getByRole('button',{name:'Same selection',exact:true}).click();
 await page.getByRole('heading',{name:'January 2027',exact:true}).waitFor();
 await page.getByRole('button',{name:'External selection',exact:true}).click();
 await page.getByRole('heading',{name:'March 2027',exact:true}).waitFor();
 const phone = await page.context().browser().newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
 });
 try {
  const touch = await phone.newPage();
  await touch.goto(page.url());
  for (const label of ['Property select', 'Property combobox']) {
   const trigger = touch.getByLabel(label, { exact: true }).first();
   await trigger.tap();
   const last = touch.getByRole('option', { name: 'Timezone 15', exact: true });
   await last.scrollIntoViewIfNeeded();
   const bottom = await last.evaluate(option => option.getBoundingClientRect().bottom - innerHeight);
   if (bottom > 0) throw Error(label + ' last option clipped by ' + bottom + 'px');
   await last.tap();
   await last.waitFor({ state: 'hidden' });
   if (!(await trigger.innerText()).includes('Timezone 15')) throw Error(label + ' did not accept the last option');
  }
 } finally { await phone.close(); }
 await page.evaluate(value=>localStorage.setItem('property-control-matrix-final',JSON.stringify(value)), {results,focus,association,sheet,calendar:'PASS'}); return {association,sheet,calendar:'PASS'};
}
