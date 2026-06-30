export default () => {
  const toast = useToast();

  function success(title: string, description: string = '') {
    toast.add({
      color: 'blue',
      title,
      description,
      icon: 'i-lucide:check-circle-2',
      timeout: 5000,
    });
  }
  function info(title: string, description: string = '') {
    toast.add({
      color: 'gray',
      title,
      description,
      icon: 'i-lucide:info',
      timeout: 5000,
    });
  }
  function warning(title: string, description: string = '') {
    toast.add({
      color: 'orange',
      title,
      description,
      icon: 'i-lucide:triangle-alert',
      timeout: 5000,
    });
  }
  function error(title: string, description: string = '') {
    toast.add({
      color: 'rose',
      title,
      description,
      icon: 'i-lucide:x-circle',
      timeout: 5000,
    });
  }

  return {
    info,
    warning,
    success,
    error,
  };
};
