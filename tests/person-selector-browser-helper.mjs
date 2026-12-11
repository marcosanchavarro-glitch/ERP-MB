export async function choosePerson(page,label,query,match){
 const input=page.getByRole('combobox',{name:label,exact:true});await input.fill(query);await page.locator('.person-selector-popup:popover-open [role=option]').filter({hasText:match}).first().click();
}
