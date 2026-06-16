document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const feedContainer = document.getElementById('feed-container');
    const refreshBtn = document.getElementById('refresh-btn');
    const themeToggleBtn = document.getElementById('theme-toggle');
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const filterPills = document.querySelectorAll('.pill');
    const emptyState = document.getElementById('empty-state');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    
    // Sidebar Stats
    const statFeatures = document.getElementById('stat-features');
    const statIssues = document.getElementById('stat-issues');
    const statDeprecations = document.getElementById('stat-deprecations');
    const lastFetchedTime = document.getElementById('last-fetched-time');
    const fetchSource = document.getElementById('fetch-source');
    const toast = document.getElementById('toast');

    // Tweet Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const modalCloseOverlay = document.getElementById('modal-close-overlay');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const tweetIntentBtn = document.getElementById('tweet-intent-btn');
    const charCounter = document.getElementById('char-counter');
    const progressCircle = document.getElementById('progress-circle');

    // State Variables
    let allReleaseNotes = [];
    let activeFilter = 'all';
    let searchQuery = '';
    const charLimit = 280;
    const circleCircumference = 62.83; // 2 * PI * r (r=10)

    // Initializations
    initTheme();
    loadReleaseNotes(false);

    // Event Listeners
    refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    themeToggleBtn.addEventListener('click', toggleTheme);
    searchInput.addEventListener('input', handleSearch);
    searchClearBtn.addEventListener('click', clearSearch);
    resetFiltersBtn.addEventListener('click', resetFilters);

    filterPills.forEach(pill => {
        pill.addEventListener('click', () => {
            filterPills.forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            activeFilter = pill.getAttribute('data-filter');
            renderFeed();
        });
    });

    // Close Modal Events
    modalCloseBtn.addEventListener('click', hideTweetModal);
    modalCloseOverlay.addEventListener('click', hideTweetModal);
    tweetTextarea.addEventListener('input', updateCharCount);

    // Initialize Theme
    function initTheme() {
        const savedTheme = localStorage.getItem('theme') || 'dark';
        document.documentElement.setAttribute('data-theme', savedTheme);
        updateThemeIcons(savedTheme);
    }

    function toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        updateThemeIcons(newTheme);
    }

    function updateThemeIcons(theme) {
        const moonIcon = themeToggleBtn.querySelector('.moon-icon');
        const sunIcon = themeToggleBtn.querySelector('.sun-icon');
        if (theme === 'light') {
            moonIcon.classList.add('hidden');
            sunIcon.classList.remove('hidden');
        } else {
            moonIcon.classList.remove('hidden');
            sunIcon.classList.add('hidden');
        }
    }

    // Load Release Notes from API
    async function loadReleaseNotes(forceRefresh = false) {
        setLoadingState(true);
        hideToast();

        try {
            const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.status === 'success' || result.status === 'warning') {
                allReleaseNotes = result.data.entries || [];
                
                // Update Metadata
                lastFetchedTime.textContent = result.data.last_fetched || 'Just now';
                fetchSource.textContent = result.source === 'cache' ? 'Cached Data' : 'Live Data';
                
                if (result.status === 'warning') {
                    showToast(result.message, 'warning');
                } else if (forceRefresh) {
                    showToast('Release notes successfully updated!', 'success');
                }
                
                updateStats();
                renderFeed();
            } else {
                throw new Error(result.message || 'Unknown error occurred.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showToast(`Error: ${error.message}`, 'error');
            setLoadingState(false);
            
            // If we have no data, show empty timeline
            if (allReleaseNotes.length === 0) {
                feedContainer.innerHTML = `<p class="error-text">Failed to load release notes. Please click "Refresh Notes" to try again.</p>`;
            }
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            refreshBtn.classList.add('loading');
            refreshBtn.disabled = true;
            renderSkeletalLoaders();
        } else {
            refreshBtn.classList.remove('loading');
            refreshBtn.disabled = false;
        }
    }

    function showToast(message, type) {
        toast.className = `toast-alert ${type}`;
        toast.textContent = message;
        toast.classList.remove('hidden');
        
        // Auto hide success alerts after 4s
        if (type === 'success') {
            setTimeout(hideToast, 4000);
        }
    }

    function hideToast() {
        toast.classList.add('hidden');
    }

    // Render Skeletal Loaders while loading
    function renderSkeletalLoaders() {
        feedContainer.innerHTML = `
            <div class="skeletal-group">
                <div class="skeletal-day-header"></div>
                <div class="skeletal-card"></div>
                <div class="skeletal-card"></div>
            </div>
            <div class="skeletal-group">
                <div class="skeletal-day-header"></div>
                <div class="skeletal-card"></div>
            </div>
        `;
    }

    // Update stats counters
    function updateStats() {
        let featuresCount = 0;
        let issuesCount = 0;
        let deprecationsCount = 0;

        allReleaseNotes.forEach(entry => {
            entry.updates.forEach(update => {
                const type = update.type.toLowerCase();
                if (type.includes('feature')) featuresCount++;
                else if (type.includes('issue') || type.includes('fix')) issuesCount++;
                else if (type.includes('deprecat')) deprecationsCount++;
            });
        });

        animateCounter(statFeatures, featuresCount);
        animateCounter(statIssues, issuesCount);
        animateCounter(statDeprecations, deprecationsCount);
    }

    function animateCounter(element, target) {
        let current = 0;
        const duration = 800; // ms
        const step = Math.ceil(target / (duration / 16)) || 1;
        
        const timer = setInterval(() => {
            current += step;
            if (current >= target) {
                element.textContent = target;
                clearInterval(timer);
            } else {
                element.textContent = current;
            }
        }, 16);
    }

    // Search Operations
    function handleSearch(e) {
        searchQuery = e.target.value.toLowerCase().trim();
        if (searchQuery.length > 0) {
            searchClearBtn.classList.remove('hidden');
        } else {
            searchClearBtn.classList.add('hidden');
        }
        renderFeed();
    }

    function clearSearch() {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.classList.add('hidden');
        renderFeed();
    }

    function resetFilters() {
        clearSearch();
        activeFilter = 'all';
        filterPills.forEach(p => {
            p.classList.remove('active');
            if (p.getAttribute('data-filter') === 'all') {
                p.classList.add('active');
            }
        });
        renderFeed();
    }

    // Render Timeline Feed with filters
    function renderFeed() {
        setLoadingState(false);
        feedContainer.innerHTML = '';
        
        let matchFound = false;

        allReleaseNotes.forEach(entry => {
            // Filter individual updates within this entry
            const filteredUpdates = entry.updates.filter(update => {
                // Apply type filter
                const type = update.type.toLowerCase();
                let matchesFilter = false;
                
                if (activeFilter === 'all') {
                    matchesFilter = true;
                } else if (activeFilter === 'feature') {
                    matchesFilter = type.includes('feature');
                } else if (activeFilter === 'issue') {
                    matchesFilter = type.includes('issue') || type.includes('fix');
                } else if (activeFilter === 'deprecation') {
                    matchesFilter = type.includes('deprecat');
                } else if (activeFilter === 'other') {
                    matchesFilter = !type.includes('feature') && !type.includes('issue') && !type.includes('fix') && !type.includes('deprecat');
                }

                // Apply search filter
                let matchesSearch = true;
                if (searchQuery.length > 0) {
                    const textContent = update.text.toLowerCase();
                    const typeContent = update.type.toLowerCase();
                    matchesSearch = textContent.includes(searchQuery) || typeContent.includes(searchQuery);
                }

                return matchesFilter && matchesSearch;
            });

            // If entry has updates after filtering, render it
            if (filteredUpdates.length > 0) {
                matchFound = true;
                const dayGroup = document.createElement('div');
                dayGroup.className = 'day-group';

                // Dot on timeline
                const dot = document.createElement('div');
                dot.className = 'day-node-dot';
                dayGroup.appendChild(dot);

                // Header
                const header = document.createElement('div');
                header.className = 'day-header';
                header.innerHTML = `
                    <h2 class="day-title">${entry.display_date}</h2>
                    <a href="${entry.link}" target="_blank" rel="noopener noreferrer" class="day-link">
                        <span>Original notes</span>
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <line x1="7" y1="17" x2="17" y2="7"></line>
                            <polyline points="7 7 17 7 17 17"></polyline>
                        </svg>
                    </a>
                `;
                dayGroup.appendChild(header);

                // Render Update Cards
                filteredUpdates.forEach(update => {
                    const card = document.createElement('div');
                    card.className = 'update-card';
                    card.setAttribute('data-id', `${entry.id}-${update.id}`);

                    // Clean class name for type badge styling
                    let typeClass = 'general';
                    const lowerType = update.type.toLowerCase();
                    if (lowerType.includes('feature')) typeClass = 'feature';
                    else if (lowerType.includes('issue') || lowerType.includes('fix')) typeClass = 'issue';
                    else if (lowerType.includes('deprecat')) typeClass = 'deprecation';
                    
                    card.innerHTML = `
                        <div class="card-top">
                            <span class="type-badge ${typeClass}">${update.type}</span>
                        </div>
                        <div class="card-content">
                            ${update.html}
                        </div>
                        <div class="card-actions">
                            <button class="tweet-select-btn">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path>
                                </svg>
                                <span>Draft Tweet</span>
                            </button>
                        </div>
                    `;

                    // Handle card selection
                    const tweetBtn = card.querySelector('.tweet-select-btn');
                    tweetBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        selectCardForTweet(card, entry, update);
                    });

                    // Direct card selection
                    card.addEventListener('click', () => {
                        document.querySelectorAll('.update-card').forEach(c => c.classList.remove('selected'));
                        card.classList.add('selected');
                    });

                    dayGroup.appendChild(card);
                });

                feedContainer.appendChild(dayGroup);
            }
        });

        // Toggle empty state
        if (matchFound) {
            emptyState.classList.add('hidden');
        } else {
            emptyState.classList.remove('hidden');
        }
    }

    // Select Card for Tweet
    function selectCardForTweet(cardElement, entry, update) {
        // Highlight selection
        document.querySelectorAll('.update-card').forEach(c => c.classList.remove('selected'));
        cardElement.classList.add('selected');

        // Formulate Tweet Draft
        // Format: "📢 BigQuery Feature: [First 120 chars...] #GoogleCloud #BigQuery [Link]"
        const badge = `📢 BQ ${update.type}: `;
        const tags = ` #GoogleCloud #BigQuery`;
        const link = ` ${entry.link}`;
        
        // Calculate remaining character count for text
        const reservedLen = badge.length + tags.length + link.length;
        const availableTextLen = charLimit - reservedLen - 5; // offset for ellipses
        
        let textContent = update.text;
        if (textContent.length > availableTextLen) {
            textContent = textContent.slice(0, availableTextLen) + '...';
        }
        
        const draftContent = `${badge}${textContent}${tags}${link}`;
        
        // Populate modal text field
        tweetTextarea.value = draftContent;
        updateCharCount();
        
        // Show Modal
        showTweetModal();
    }

    function showTweetModal() {
        tweetModal.classList.remove('hidden');
        tweetTextarea.focus();
    }

    function hideTweetModal() {
        tweetModal.classList.add('hidden');
    }

    // Update real-time character count and progress circle
    function updateCharCount() {
        const text = tweetTextarea.value;
        const textLength = text.length;
        const charsLeft = charLimit - textLength;
        
        charCounter.textContent = charsLeft;
        
        // Update circular progress ring
        const percentage = Math.min((textLength / charLimit) * 100, 100);
        const offset = circleCircumference - (circleCircumference * percentage) / 100;
        progressCircle.style.strokeDashoffset = offset;
        
        // Warning triggers based on remaining characters
        if (charsLeft <= 0) {
            progressCircle.style.stroke = '#e11d48'; // Red
            charCounter.className = 'counter-text warning';
            tweetIntentBtn.classList.add('disabled');
            tweetIntentBtn.disabled = true;
        } else if (charsLeft <= 20) {
            progressCircle.style.stroke = '#eab308'; // Yellow
            charCounter.className = 'counter-text';
            tweetIntentBtn.classList.remove('disabled');
            tweetIntentBtn.disabled = false;
        } else {
            progressCircle.style.stroke = 'var(--accent-blue)'; // Blue
            charCounter.className = 'counter-text';
            tweetIntentBtn.classList.remove('disabled');
            tweetIntentBtn.disabled = false;
        }
        
        // Disable completely if empty
        if (textLength === 0) {
            tweetIntentBtn.classList.add('disabled');
            tweetIntentBtn.disabled = true;
        }
    }

    // Launch Twitter Web Intent on Click
    tweetIntentBtn.addEventListener('click', () => {
        if (tweetIntentBtn.disabled) return;
        
        const text = encodeURIComponent(tweetTextarea.value);
        const intentUrl = `https://twitter.com/intent/tweet?text=${text}`;
        
        window.open(intentUrl, '_blank', 'noopener,noreferrer,width=550,height=420');
        hideTweetModal();
    });
});
