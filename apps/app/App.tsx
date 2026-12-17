import { useEffect } from 'react';
import '@pwa/features/pages';
import { useUpdateAlert } from '@pwa/features/update-alert/use-update-alert';

// Reactのページ切り替えはルーターを使用

const App = () => {
  useEffect(() => {
    useUpdateAlert();
  }, []);

  return (
    <>
      {/* <StartPage /> */}
      {/* <ResultPage /> */}
    </>
  );
};

export default App;