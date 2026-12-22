export const metadata = { title: 'Opening times', description: 'When the bakery is open, including holidays.' };

export default function OpeningTimes() {
  return (
    <>
      <h1>Opening times</h1>
      <ul>
        <li>Monday to Friday: 7am to 4pm</li>
        <li>Saturday: 8am to 3pm</li>
        <li>Sunday: closed</li>
      </ul>
      <h2>Christmas</h2>
      <p>Closed 25 to 28 December. Open 8am to 1pm on Christmas Eve for collections.</p>
    </>
  );
}
