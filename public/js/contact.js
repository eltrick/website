function unobfuscate(id)
{
    let contactInfo = {
        "email": "lucifer_ct@eltrick.uk"
    }

    document.getElementById(id).innerHTML = contactInfo[id];
    document.getElementById(id).classList.remove("obfuscated");
}