// Select DOM elements for handling actions and displaying results.
const btnSeed = document.getElementById('btn-seed');
const btnMatch = document.getElementById('btn-match');
const btnReferral = document.getElementById('btn-referral');

const inputJob = document.getElementById('input-job');
const inputFrom = document.getElementById('input-from');
const inputTo = document.getElementById('input-to');

const displayArea = document.getElementById('results-display');
const loader = document.getElementById('results-loader');

/**
 * Utility: Updates the output panel in the DOM.
 * @param {string} text - Plain text or formatted string.
 * @param {boolean} isError - Whether the output represents an error state.
 */
function updateDisplay(text, isError = false) {
    displayArea.textContent = text;
    if (isError) {
        displayArea.style.color = '#ef4444'; // Red for errors
    } else {
        displayArea.style.color = '#38bdf8'; // Indigo/Cyan for success
    }
}

/**
 * Utility: Shows or hides the loading spinner.
 * @param {boolean} show - True to display loader, false to hide.
 */
function toggleLoader(show) {
    if (show) {
        loader.classList.remove('hidden');
        displayArea.classList.add('hidden');
    } else {
        loader.classList.add('hidden');
        displayArea.classList.remove('hidden');
    }
}

/**
 * API Call: Seed Database
 * Triggered on clicking the "Seed Database" button.
 * Sends a GET request to /seed which populates mock nodes & relationships.
 */
btnSeed.addEventListener('click', async () => {
    toggleLoader(true);
    try {
        const response = await fetch('/seed');
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to seed database');
        }
        
        updateDisplay(JSON.stringify(data, null, 2));
    } catch (error) {
        updateDisplay(`Error Seeding: ${error.message}`, true);
    } finally {
        toggleLoader(false);
    }
});

/**
 * API Call: User-Job Match
 * Triggered on clicking "Find Matches".
 * Fetches matching users for the input job title via /match/:jobTitle.
 */
btnMatch.addEventListener('click', async () => {
    const jobTitle = inputJob.value.trim();
    if (!jobTitle) {
        updateDisplay('Please enter a job title.', true);
        return;
    }
    
    toggleLoader(true);
    try {
        // Dynamic route parameter usage
        const response = await fetch(`/match/${encodeURIComponent(jobTitle)}`);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to fetch job matches');
        }
        
        if (data.matches && data.matches.length === 0) {
            updateDisplay("No matching users found with the required skills for this job.");
        } else {
            updateDisplay(JSON.stringify(data, null, 2));
        }
    } catch (error) {
        updateDisplay(`Error Matching: ${error.message}`, true);
    } finally {
        toggleLoader(false);
    }
});

/**
 * API Call: Referral Path Finder
 * Triggered on clicking "Find Referral Path".
 * Fetches referral steps via /referral?from=UserA&to=UserB.
 */
btnReferral.addEventListener('click', async () => {
    const fromUser = inputFrom.value.trim();
    const toUser = inputTo.value.trim();
    
    if (!fromUser || !toUser) {
        updateDisplay('Please enter both "From" and "To" user names.', true);
        return;
    }
    
    toggleLoader(true);
    try {
        // Query parameters usage: ?from=X&to=Y
        const response = await fetch(`/referral?from=${encodeURIComponent(fromUser)}&to=${encodeURIComponent(toUser)}`);
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Failed to find referral path');
        }
        
        if (data.names && data.names.length === 0) {
            updateDisplay(`No referral path found from '${fromUser}' to '${toUser}' (within 3 hops max).`);
        } else {
            updateDisplay(JSON.stringify(data, null, 2));
        }
    } catch (error) {
        updateDisplay(`Error finding path: ${error.message}`, true);
    } finally {
        toggleLoader(false);
    }
});
