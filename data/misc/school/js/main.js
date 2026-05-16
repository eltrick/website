let books = [
    { id: 1, title: "The Great Gatsby", author: "F. Scott Fitzgerald", isbn: "9780743273565", genre: "Classic", quantity: 5, available: 3, cover: "https://placehold.co/150x220/007bff/white?text=Gatsby", publishedDate: "1925-04-10" },
    { id: 2, title: "To Kill a Mockingbird", author: "Harper Lee", isbn: "9780061120084", genre: "Fiction", quantity: 3, available: 1, cover: "https://placehold.co/150x220/28a745/white?text=Mockingbird", publishedDate: "1960-07-11" },
    { id: 3, title: "1984", author: "George Orwell", isbn: "9780451524935", genre: "Dystopian", quantity: 7, available: 7, cover: "https://placehold.co/150x220/ffc107/black?text=1984", publishedDate: "1949-06-08" },
    { id: 4, title: "Pride and Prejudice", author: "Jane Austen", isbn: "9780141439518", genre: "Romance", quantity: 4, available: 2, cover: "https://placehold.co/150x220/dc3545/white?text=Pride+Prejudice", publishedDate: "1813-01-28" },
    { id: 5, title: "The Hobbit", author: "J.R.R. Tolkien", isbn: "9780547928227", genre: "Fantasy", quantity: 6, available: 6, cover: "https://placehold.co/150x220/17a2b8/white?text=Hobbit", publishedDate: "1937-09-21" },
];

let students = [
    { id: 101, name: "Alice Smith", email: "[email protected]", grade: "10A", borrowedBooksCount: 0 },
    { id: 102, name: "Bob Johnson", email: "[email protected]", grade: "9B", borrowedBooksCount: 0 },
    { id: 103, name: "Charlie Brown", email: "[email protected]", grade: "11C", borrowedBooksCount: 0 },
    { id: 104, name: "Diana Prince", email: "[email protected]", grade: "10A", borrowedBooksCount: 0 }
];

let borrowedItems = [
    // Example: { id: 1, bookId: 1, studentId: 101, borrowDate: "2025-05-01", dueDate: "2025-05-15", returned: false, returnDate: null }
];

function updateStudentBorrowedCounts() {
    students.forEach(student => {
        student.borrowedBooksCount = borrowedItems.filter(item => item.studentId === student.id && !item.returned).length;
    });
}

function showMessage(title, text, icon = 'success') {
    Swal.fire({
        title: title,
        text: text,
        icon: icon,
        confirmButtonColor: '#0d6efd',
        timer: icon === 'success' ? 2000 : 3500,
        timerProgressBar: true
    });
}

function generateId(arr) {
    return arr.length > 0 ? Math.max(...arr.map(item => item.id)) + 1 : 1;
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const options = { year: 'numeric', month: 'short', day: 'numeric' }; // Using short month for brevity
    return new Date(dateString).toLocaleDateString(undefined, options);
}

const mainContent = document.getElementById('main-content');

function renderDashboard() {
    updateStudentBorrowedCounts(); // Ensure counts are up-to-date
    const totalBooks = books.length;
    const totalBookCopies = books.reduce((sum, book) => sum + book.quantity, 0);
    const currentlyBorrowed = borrowedItems.filter(item => !item.returned).length;
    const totalStudents = students.length;
    const today = new Date().toISOString().split('T')[0];
    const overdueBooksCount = borrowedItems.filter(item => !item.returned && item.dueDate < today).length;

    mainContent.innerHTML = `
                <div class="content-section" data-aos="fade-up">
                    <h2><i class="fas fa-tachometer-alt me-2"></i>Dashboard Overview</h2>
                    <div class="row g-4">
                        <div class="col-xl-3 col-lg-6 col-md-6">
                            <div class="card dashboard-card bg-primary-custom text-white h-100">
                                <div class="card-body"><div><h5 class="card-title">Total Book Titles</h5><p class="card-text fs-2 fw-bold">${totalBooks}</p></div><div class="card-icon"><i class="fas fa-book"></i></div></div>
                            </div>
                        </div>
                        <div class="col-xl-3 col-lg-6 col-md-6">
                            <div class="card dashboard-card bg-success-custom text-white h-100">
                                <div class="card-body"><div><h5 class="card-title">Total Book Copies</h5><p class="card-text fs-2 fw-bold">${totalBookCopies}</p></div><div class="card-icon"><i class="fas fa-layer-group"></i></div></div>
                            </div>
                        </div>
                        <div class="col-xl-3 col-lg-6 col-md-6">
                            <div class="card dashboard-card bg-info-custom text-dark h-100">
                                <div class="card-body"><div><h5 class="card-title">Books Borrowed</h5><p class="card-text fs-2 fw-bold">${currentlyBorrowed}</p></div><div class="card-icon"><i class="fas fa-hand-holding-heart"></i></div></div>
                            </div>
                        </div>
                        <div class="col-xl-3 col-lg-6 col-md-6">
                            <div class="card dashboard-card bg-danger-custom text-white h-100">
                                <div class="card-body"><div><h5 class="card-title">Overdue Books</h5><p class="card-text fs-2 fw-bold">${overdueBooksCount}</p></div><div class="card-icon"><i class="fas fa-exclamation-triangle"></i></div></div>
                            </div>
                        </div>
                         <div class="col-xl-3 col-lg-6 col-md-6">
                            <div class="card dashboard-card bg-warning-custom text-dark h-100">
                                <div class="card-body"><div><h5 class="card-title">Registered Students</h5><p class="card-text fs-2 fw-bold">${totalStudents}</p></div><div class="card-icon"><i class="fas fa-users"></i></div></div>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="content-section mt-4" data-aos="fade-up" data-aos-delay="100">
                    <h2><i class="fas fa-chart-line me-2"></i>Quick Stats</h2>
                    <div class="row">
                        <div class="col-lg-12"><canvas id="quickStatsChart" style="max-height: 300px;"></canvas></div>
                    </div>
                </div>`;
    renderQuickStatsChart();
}

function renderQuickStatsChart() {
    const ctx = document.getElementById('quickStatsChart')?.getContext('2d');
    if (!ctx) return;
    const genres = [...new Set(books.map(book => book.genre))];
    const booksPerGenre = genres.map(genre => books.filter(book => book.genre === genre).length);
    new Chart(ctx, { /* ... chart config ... */
        type: 'bar',
        data: {
            labels: genres,
            datasets: [{
                label: 'Books per Genre', data: booksPerGenre,
                backgroundColor: ['rgba(255, 99, 132, 0.7)', 'rgba(54, 162, 235, 0.7)', 'rgba(255, 206, 86, 0.7)', 'rgba(75, 192, 192, 0.7)', 'rgba(153, 102, 255, 0.7)', 'rgba(255, 159, 64, 0.7)', 'rgba(199, 199, 199, 0.7)'],
                borderColor: ['rgba(255, 99, 132, 1)', 'rgba(54, 162, 235, 1)', 'rgba(255, 206, 86, 1)', 'rgba(75, 192, 192, 1)', 'rgba(153, 102, 255, 1)', 'rgba(255, 159, 64, 1)', 'rgba(199, 199, 199, 1)'],
                borderWidth: 1
            }]
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }, plugins: { legend: { display: false }, title: { display: true, text: 'Number of Book Titles by Genre' } } }
    });
}

function changeWindow(location) {
    document.getElementsByClassName("active")[0].classList.remove("active");
    document.getElementById(location).classList.add("active");

    switch (location) {
        case "dashboard":
            renderDashboard();
            break;
    }
}