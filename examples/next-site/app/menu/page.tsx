export const metadata = { title: 'Menu', description: 'Our breads, cakes and drinks, with prices.' };

export default function Menu() {
  return (
    <>
      <h1>Menu</h1>
      <h2>Bread</h2>
      <table>
        <thead><tr><th>Loaf</th><th>Price</th><th>Gluten free</th></tr></thead>
        <tbody>
          <tr><td>Sourdough</td><td>£4.20</td><td>No</td></tr>
          <tr><td>Seeded rye</td><td>£4.50</td><td>No</td></tr>
          <tr><td>Buckwheat loaf</td><td>£5.00</td><td>Yes</td></tr>
        </tbody>
      </table>
      <h2>Cakes</h2>
      <ul>
        <li>Lemon drizzle slice, £3.20</li>
        <li>Carrot cake, £3.50 (contains walnuts)</li>
        <li>Chocolate brownie, £2.80 (gluten free)</li>
      </ul>
      <form><label>Order ahead <input name="order" /></label><button>Send</button></form>
    </>
  );
}
