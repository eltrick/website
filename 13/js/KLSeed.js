const names = {};

function ruleseedInvokeSetRules()
{
	let sectionElements = Array.from(document.getElementsByClassName('page-header-section-title'));
	// Checking if the names object has a length of 0 so that we don't initialize it twice.
	if(Object.entries(names).length === 0) {
		let i = 0;
		// Stores the headers by the id indency.
		sectionElements.forEach(x => {
			names[i] = x.innerText;
			x.setAttribute('name-id', i);
			i++;
		});
	}
	
	// Whether the URL contains a seed.
    if (/^#(\d+)$/.exec(window.location.hash) && (RegExp.$1 | 0) !== 1)
    {
        var seed = RegExp.$1 | 0;
        document.body.classList.add('ruleseed-active');
        Array.from(document.getElementsByClassName('ruleseed-header')).forEach(x => { x.innerText = 'COOKIE: ' + seed });
		
		// Iterate over each page header section title element, add the 'ruleseed-seeded' class, get the actual section title by using the custom 'name-id' attribute and appending the rule seed value.
        sectionElements.forEach(x => { 
			x.classList.add('ruleseed-seeded'); 
			x.innerText = names[x.getAttribute('name-id')] + ' — Cookie: ' + seed;
		});
        setRules(seed);
    }
    else
    {
        document.body.classList.remove('ruleseed-active');
        sectionElements.forEach(x => { 
			x.classList.remove('ruleseed-seeded'); 
			x.innerText = names[x.getAttribute('name-id')];
		});
        setDefaultRules(1);
    }
}

document.addEventListener("DOMContentLoaded", function()
{
    Array.from(document.getElementsByClassName('section')).forEach(x =>
    {
        var div = document.createElement('div');
        div.className = 'ruleseed-header';
        x.insertBefore(div, x.firstChild);

        div = document.createElement('div');
        div.className = 'ruleseed-header';
        x.insertBefore(div, null);
    });
    ruleseedInvokeSetRules();
});

window.onhashchange = ruleseedInvokeSetRules;