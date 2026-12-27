import axios from 'axios'
async function geocodeAddress(address) {
    if (process.env.LOCAL_DEMO === "1") return {lat:17.45, lon:78.39}

    const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
    const candidates = [address.trim()];
    for (let i = 1; i < parts.length; i++) {
        const shorter = parts.slice(i).join(', ');
        if (shorter.length >= 3) candidates.push(shorter);
    }

    try {
        for (const candidate of candidates) {
            const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(candidate)}&format=json&limit=1`;
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': 'HabinestApp/1.0 (contact: saibharadwaja1000@gmail.com)'
                }
            });

            if (response.data && response.data.length > 0) {
                const { lat, lon } = response.data[0];
                return { lat, lon };
            }
        }
        throw new Error('No coordinates found for the given address.');
    } catch (error) {
        throw new Error('Geocoding failed: ' + error);
    }
}



export default geocodeAddress

